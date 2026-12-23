/** O que a tela do atendente pede ao servidor: guardar a chave da IA e testar uma conversa. Só quem administra. */
import { chaveDaIaServe, motivoDaIa, perguntarParaIa, type FalaDaConversa } from "../_shared/atendente/ia.ts";
import { lerConfig } from "../_shared/atendente/regras.ts";
import { cors, entrar, json } from "../_shared/telefonia/resposta.ts";

const texto = (v: unknown, maximo: number) => (typeof v === "string" ? v.trim().slice(0, maximo) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { db, quem } = await entrar(req);
    if (!quem.ok) return json({ error: quem.erro }, quem.status);
    if (!quem.administra) return json({ error: "Só quem administra a empresa configura o atendente." }, 403);
    const corpo = await req.json().catch(() => ({}));

    if (corpo.acao === "chave") {
      const chave = texto(corpo.chave, 300);
      if (!chave) return json({ error: "Cole a chave da IA." }, 400);
      if (!(await chaveDaIaServe(chave))) return json({ error: "A Anthropic não reconheceu esta chave." }, 400);
      await db.from("atendente_secrets").upsert({ org_id: quem.orgId, anthropic_key: chave }).throwOnError();
      return json({ ok: true });
    }
    if (corpo.acao === "remover_chave") {
      await db.from("atendente_secrets").delete().eq("org_id", quem.orgId).throwOnError();
      return json({ ok: true });
    }
    if (corpo.acao !== "testar") return json({ error: "Ação desconhecida" }, 400);

    const [{ data: propria }, { data: telefonia }, { data: empresa }] = await Promise.all([
      db.from("atendente_secrets").select("anthropic_key").eq("org_id", quem.orgId).maybeSingle(),
      db.from("telefonia_secrets").select("anthropic_key").eq("org_id", quem.orgId).maybeSingle(),
      db.from("organizations").select("name").eq("id", quem.orgId).maybeSingle(),
    ]);
    const chave = propria?.anthropic_key ?? telefonia?.anthropic_key;
    if (!chave) return json({ error: "Cadastre a chave da IA para testar." }, 400);
    const conversa = (Array.isArray(corpo.conversa) ? corpo.conversa : []).slice(-30)
      .map((f: { quem?: string; texto?: unknown }): FalaDaConversa => ({ quem: f.quem === "cliente" ? "cliente" : "atendente", texto: texto(f.texto, 2000) }))
      .filter((f: FalaDaConversa) => f.texto);
    if (!conversa.length) return json({ error: "Escreva uma mensagem para testar." }, 400);
    try {
      // A configuração vem da tela: testa-se o que está escrito, antes de salvar.
      return json(await perguntarParaIa(chave, {
        config: lerConfig(corpo.config), empresa: empresa?.name ?? "", nome: texto(corpo.nome, 60), conversa,
        instrucao: texto(corpo.instrucao, 2000), jaDisse: texto(corpo.ja_disse, 4000) || null, agora: new Date(),
      }));
    } catch (e) {
      console.error("atendente testar", e instanceof Error ? e.message : e);
      return json({ error: motivoDaIa(e) }, 400);
    }
  } catch (e) {
    console.error("atendente", e instanceof Error ? e.message : e);
    return json({ error: "Não foi possível concluir. Tente de novo." }, 500);
  }
});
