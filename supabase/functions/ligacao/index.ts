/**
 * Começa uma ligação, ou refaz a transcrição de uma.
 *
 * O número sai do cadastro, lido com a sessão de quem pediu. O navegador nunca diz para onde
 * discar: quem roubasse uma sessão ligaria para qualquer lugar, na conta da empresa.
 */
import { paraDiscar } from "../_shared/telefonia/numero.ts";
import { passeAoVivo } from "../_shared/telefonia/ia.ts";
import { depois, falhou, resumirLigacao, transcrever } from "../_shared/telefonia/processar.ts";
import { cors, entrar, json } from "../_shared/telefonia/resposta.ts";
import { acessoDoNavegador } from "../_shared/telefonia/twilio.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sessao, db, quem } = await entrar(req, "ligacao");
    if (!quem.ok) return json({ error: quem.erro }, quem.status);
    const corpo = await req.json().catch(() => ({}));
    const { data: s } = await db.from("telefonia_secrets").select("*").eq("org_id", quem.orgId).maybeSingle();

    if (corpo.acao === "transcrever") {
      const { data: l } = await sessao.from("ligacoes").select("id, created_at, gravacao, transcricao").eq("id", String(corpo.ligacao)).maybeSingle();
      if (!l?.gravacao) return json({ error: "Esta ligação não tem gravação." }, 404);
      if (!s?.deepgram_key) return json({ error: "Falta a chave de transcrição em Conexões, Telefone." }, 400);
      await depois((l.transcricao ? resumirLigacao(db, s, l, l.transcricao) : transcrever(db, s, l)).catch((e) => falhou(db, l.id, e)));
      return json({ ok: true });
    }

    const { data: conta } = await db.from("telefonia_contas").select("*").eq("org_id", quem.orgId).maybeSingle();
    if (!conta?.ligada || !s) return json({ error: "O telefone da empresa não está conectado." }, 400);
    const { data: contato } = await sessao.from("contacts").select("id, phone, descadastrado_em").eq("id", String(corpo.contato)).maybeSingle();
    if (!contato) return json({ error: "Contato não encontrado." }, 404);
    if (contato.descadastrado_em) return json({ error: "Esta pessoa pediu para não receber contato." }, 403);
    const numero = paraDiscar(contato.phone);
    if (!numero) return json({ error: "O telefone deste contato está incompleto. Confira o DDD." }, 400);
    const negocio = corpo.negocio ? (await sessao.from("deals").select("id").eq("id", String(corpo.negocio)).maybeSingle()).data?.id ?? null : null;

    const { data: ligacao } = await db.from("ligacoes")
      .insert({ org_id: quem.orgId, user_id: quem.userId, contact_id: contato.id, deal_id: negocio, numero }).select("id").single().throwOnError();
    const [acesso, ao_vivo] = await Promise.all([
      acessoDoNavegador({ conta: conta.conta, app: conta.app, chave: s.api_key_sid, segredo: s.api_key_secret, quem: quem.userId.replace(/-/g, "_") }),
      // Escrever o que a pessoa fala é registrar a conversa: só onde a empresa escolheu gravar.
      conta.gravar && s.deepgram_key ? passeAoVivo(s.deepgram_key) : null,
    ]);
    return json({ ligacao: ligacao!.id, acesso, gravando: conta.gravar, ao_vivo });
  } catch (e) {
    console.error("ligacao", e instanceof Error ? e.message : e);
    return json({ error: "Não deu para começar a ligação." }, 500);
  }
});
