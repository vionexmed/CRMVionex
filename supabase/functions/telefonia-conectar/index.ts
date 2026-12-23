/**
 * Liga a conta de telefonia da empresa. Só quem administra.
 *
 * A pessoa cola o Account SID e o Auth Token e escolhe o número. A chave do navegador e o
 * aplicativo que recebe as chamadas são criados aqui, na conta dela.
 */
import { chaveDaDeepgramServe, chaveDoClaudeServe } from "../_shared/telefonia/ia.ts";
import { enderecoDoWebhook } from "../_shared/telefonia/processar.ts";
import { cors, entrar, json } from "../_shared/telefonia/resposta.ts";
import { criarAplicativo, criarChave, listarNumeros, type Conta } from "../_shared/telefonia/twilio.ts";

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { db, quem } = await entrar(req, "ligacao");
    if (!quem.ok) return json({ error: quem.erro }, quem.status);
    if (!quem.administra) return json({ error: "Só quem administra a empresa conecta o telefone." }, 403);
    const corpo = await req.json().catch(() => ({}));

    const { data: atual } = await db.from("telefonia_contas").select("*").eq("org_id", quem.orgId).maybeSingle();
    const { data: segredos } = await db.from("telefonia_secrets").select("*").eq("org_id", quem.orgId).maybeSingle();

    if (corpo.acao === "alternar") {
      if (!atual) return json({ error: "Conecte uma conta primeiro." }, 400);
      await db.from("telefonia_contas").update({ ligada: corpo.ligada === true }).eq("org_id", quem.orgId).throwOnError();
      return json({ ok: true });
    }

    const novoToken = texto(corpo.auth_token);
    const conta = texto(corpo.conta) || atual?.conta || "";
    const token = novoToken || (conta === atual?.conta ? segredos?.auth_token : "") || "";
    if (!/^AC[0-9a-f]{32}$/i.test(conta)) return json({ error: "O Account SID começa com AC e tem 34 caracteres." }, 400);
    if (!token) return json({ error: "Informe o Auth Token." }, 400);
    const acesso: Conta = { conta, usuario: conta, senha: token };
    const numeros = await listarNumeros(acesso);
    if (corpo.acao === "numeros") return json({ numeros });
    if (corpo.acao !== "salvar") return json({ error: "Ação desconhecida" }, 400);

    if (!numeros.some((n) => n.numero === corpo.numero)) return json({ error: "Este número não é desta conta da Twilio." }, 400);
    const deepgram = texto(corpo.deepgram_key), claude = texto(corpo.anthropic_key);
    const [dgOk, claudeOk] = await Promise.all([!deepgram || chaveDaDeepgramServe(deepgram), !claude || chaveDoClaudeServe(claude)]);
    if (!dgOk) return json({ error: "A Deepgram não reconheceu a chave de transcrição." }, 400);
    if (!claudeOk) return json({ error: "A Anthropic não reconheceu a chave da IA." }, 400);

    // Salvar de novo não cria outra chave nem outro aplicativo na conta da pessoa.
    const mesma = atual?.conta === conta && !!segredos;
    const app = mesma ? atual.app : await criarAplicativo(acesso, `${enderecoDoWebhook()}?passo=voz&empresa=${quem.orgId}`);
    const chave = mesma ? { sid: segredos.api_key_sid, segredo: segredos.api_key_secret } : await criarChave(acesso);

    const novas = { deepgram_key: deepgram || segredos?.deepgram_key || null, anthropic_key: claude || segredos?.anthropic_key || null };
    await db.from("telefonia_secrets").upsert({ org_id: quem.orgId, auth_token: token, api_key_sid: chave.sid, api_key_secret: chave.segredo, ...novas }).throwOnError();
    await db.from("telefonia_contas").upsert({
      org_id: quem.orgId, conta, app, numero: corpo.numero, ligada: true,
      gravar: corpo.gravar !== false, avisar: corpo.avisar !== false,
      transcreve: !!novas.deepgram_key, resume: !!novas.anthropic_key, atualizada_em: new Date().toISOString(),
    }).throwOnError();
    return json({ ok: true });
  } catch (e) {
    console.error("telefonia-conectar", e instanceof Error ? e.message : e);
    return json({ error: e instanceof Error ? e.message : "Não deu para conectar o telefone." }, 400);
  }
});
