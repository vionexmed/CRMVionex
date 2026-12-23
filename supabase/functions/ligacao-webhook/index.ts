/**
 * O que a operadora e a transcrição avisam. Sem JWT: a Twilio prova quem é pela assinatura,
 * conferida com o Auth Token DA EMPRESA daquela ligação, e a Deepgram, pelo selo no endereço.
 */
import { travaDaEmpresa } from "../_shared/acesso.ts";
import { lerTranscricao } from "../_shared/telefonia/ia.ts";
import { depois, enderecoDoWebhook, etapa, falhou, resumirLigacao, selo, transcrever } from "../_shared/telefonia/processar.ts";
import { banco } from "../_shared/telefonia/resposta.ts";
import { apagarGravacao, assinaturaConfere, baixarGravacao, chamar, ESTADO, falar, iguais, VAZIO } from "../_shared/telefonia/twilio.ts";

const xml = (corpo: string, status = 200) => new Response(corpo, { status, headers: { "Content-Type": "text/xml; charset=utf-8" } });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Método não aceito", { status: 405 });
  const { search, searchParams: q } = new URL(req.url);
  const passo = q.get("passo");
  const db = banco();
  try {
    if (passo === "transcricao") return await receberTranscricao(req, q);

    const campos = Object.fromEntries(new URLSearchParams(await req.text())) as Record<string, string>;
    const id = passo === "voz" ? campos.ligacao : q.get("ligacao");
    if (!id || !UUID.test(id)) return xml(VAZIO, 403);
    const { data: l } = await db.from("ligacoes").select("*").eq("id", id).maybeSingle();
    if (!l) return xml(VAZIO, 403);
    const [{ data: conta }, { data: s }] = await Promise.all([
      db.from("telefonia_contas").select("*").eq("org_id", l.org_id).maybeSingle(),
      db.from("telefonia_secrets").select("*").eq("org_id", l.org_id).maybeSingle(),
    ]);
    if (!conta || !s || campos.AccountSid !== conta.conta
      || !await assinaturaConfere(s.auth_token, enderecoDoWebhook() + search, campos, req.headers.get("X-Twilio-Signature"))) return xml(VAZIO, 403);

    const volta = (p: string) => `${enderecoDoWebhook()}?passo=${p}&ligacao=${l.id}`;

    if (passo === "voz") {
      // Uma ligação pedida vale uma chamada, de quem pediu, e logo.
      const recente = Date.now() - Date.parse(l.created_at) < 10 * 60_000;
      const dono = campos.From === `client:${String(l.user_id).replace(/-/g, "_")}`;
      if (!conta.ligada || !recente || !dono || await travaDaEmpresa(db, l.org_id, "ligacao")) return xml(falar("Não deu para completar esta ligação."));
      const { data: assumida } = await db.from("ligacoes").update({ chamada: campos.CallSid, etapa: conta.gravar ? "gravando" : "pronta" })
        .eq("id", l.id).is("chamada", null).select("id").throwOnError();
      if (!assumida?.length && l.chamada !== campos.CallSid) return xml(falar("Não deu para completar esta ligação."));
      return xml(chamar({
        de: conta.numero, para: l.numero, aoMudar: volta("estado"),
        aoGravar: conta.gravar ? volta("gravacao") : undefined, aviso: conta.gravar && conta.avisar ? volta("aviso") : undefined,
      }));
    }

    if (passo === "aviso") return xml(falar("Esta ligação será gravada."));

    if (passo === "estado") {
      const estado = ESTADO[campos.CallStatus];
      if (campos.CallStatus === "in-progress") {
        await db.from("ligacoes").update({ estado: "em_andamento" }).eq("id", l.id).eq("estado", "chamando").throwOnError();
      } else if (estado) {
        await db.rpc("encerrar_ligacao", { _id: l.id, _estado: estado, _duracao: Number(campos.CallDuration) || 0 }).throwOnError();
      }
      await depois(apagarSobras());
      return xml(VAZIO);
    }

    if (passo === "gravacao") {
      if (campos.RecordingStatus !== "completed") { await etapa(db, l.id, { etapa: "pronta" }); return xml(VAZIO); }
      // O aviso repetido chega com o áudio já guardado.
      if (l.gravacao) return xml(VAZIO);
      const acesso = { conta: conta.conta, usuario: s.api_key_sid, senha: s.api_key_secret };
      await depois((async () => {
        const caminho = `${l.org_id}/${l.id}.mp3`;
        const { error } = await db.storage.from("ligacoes").upload(caminho, await baixarGravacao(acesso, campos.RecordingSid), { contentType: "audio/mpeg", upsert: true });
        if (error) throw new Error("O áudio não pôde ser guardado.");
        await etapa(db, l.id, { gravacao: caminho });
        await apagarGravacao(acesso, campos.RecordingSid).catch(() => {});
        await transcrever(db, s, { id: l.id, gravacao: caminho });
      })().catch((e) => falhou(db, l.id, e)));
      return xml(VAZIO);
    }
    return xml(VAZIO, 400);
  } catch (e) {
    console.error("ligacao-webhook", passo, e instanceof Error ? e.message : e);
    return xml(VAZIO, 500);
  }

  async function receberTranscricao(r: Request, p: URLSearchParams) {
    const id = p.get("ligacao") ?? "";
    if (!UUID.test(id)) return new Response("{}", { status: 403 });
    const { data: l } = await db.from("ligacoes").select("id, org_id, created_at, etapa").eq("id", id).maybeSingle();
    const { data: s } = l ? await db.from("telefonia_secrets").select("*").eq("org_id", l.org_id).maybeSingle() : { data: null };
    if (!l || !s?.deepgram_key || !iguais(await selo(s.deepgram_key, id), p.get("selo") ?? "")) return new Response("{}", { status: 403 });
    if (l.etapa !== "transcrevendo") return new Response("{}");
    const falas = lerTranscricao(await r.json().catch(() => null));
    await etapa(db, id, { transcricao: falas });
    await depois(resumirLigacao(db, s, l, falas).catch((e) => falhou(db, id, e)));
    return new Response("{}");
  }

  async function apagarSobras() {
    const { data } = await db.from("gravacoes_a_apagar").select("caminho").limit(100);
    const caminhos = (data ?? []).map((g: { caminho: string }) => g.caminho);
    if (!caminhos.length) return;
    const { error } = await db.storage.from("ligacoes").remove(caminhos);
    if (!error) await db.from("gravacoes_a_apagar").delete().in("caminho", caminhos);
  }
});
