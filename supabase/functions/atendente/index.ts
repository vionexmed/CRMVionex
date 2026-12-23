/**
 * O que a tela do fluxo pede ao servidor (só quem administra): guardar a chave da IA, listar as
 * publicações do Instagram e fazer, no teste, a parte que é da IA. E o que o relógio do banco pede:
 * seguir as conversas sem resposta e renovar o acesso ao Instagram.
 */
import { motivoDaTrava } from "../_shared/acesso.ts";
import { cobrar } from "../_shared/atendente/atender.ts";
import { chaveDaIaServe, conversarComIa, escolherCaminho, motivoDaIa, type FalaDaConversa } from "../_shared/atendente/ia.ts";
import type { Caminho } from "../_shared/atendente/fluxo.ts";
import { lerConfig } from "../_shared/atendente/regras.ts";
import { publicacoesDe, renovarToken } from "../_shared/instagram/api.ts";
import { cobrarNoInstagram } from "../_shared/instagram/atender.ts";
import { emSegundoPlano, enquantoHouver } from "../_shared/fila.ts";
import { contaDoInstagram } from "../_shared/instagram/contato.ts";
import { banco, cors, entrar, json } from "../_shared/telefonia/resposta.ts";

/** O acesso do Instagram dura 60 dias, e a Meta só renova o que ainda vale e tem mais de um dia. */
async function renovarInstagram(db: ReturnType<typeof banco>) {
  const dia = 24 * 3_600_000;
  const { data } = await db.from("instagram_secrets").select("connection_id, access_token, instagram_connections!inner(is_active)")
    .eq("instagram_connections.is_active", true).lt("expires_at", new Date(Date.now() + 20 * dia).toISOString()).lt("updated_at", new Date(Date.now() - dia).toISOString()).order("expires_at").limit(200).throwOnError();
  for (const s of (data ?? []) as { connection_id: string; access_token: string }[]) {
    const r = await renovarToken(s.access_token);
    if (r.ok) {
      await db.from("instagram_secrets").update({ access_token: r.token, expires_at: new Date(Date.now() + (r.expiraEm ?? 60 * 86_400) * 1000).toISOString(), updated_at: new Date().toISOString() }).eq("connection_id", s.connection_id).throwOnError();
      await db.from("instagram_connections").update({ ultimo_erro: null }).eq("id", s.connection_id);
    } else {
      console.error("atendente: acesso do Instagram não renovado", r.erro);
      await db.from("instagram_connections").update({ ultimo_erro: "O acesso ao Instagram está para vencer e não foi renovado. Conecte a conta de novo." }).eq("id", s.connection_id);
    }
  }
  return data?.length ?? 0;
}

type Vencida = { org_id: string; numero: string; contact_id: string | null };
const texto = (v: unknown, maximo: number) => (typeof v === "string" ? v.trim().slice(0, maximo) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // Só o próprio banco, com a chave de serviço.
    if (req.headers.get("Authorization") === `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`) {
      const db = banco();
      if ((await req.json().catch(() => ({}))).acao === "renovar_instagram") return json({ ok: true, contas: await renovarInstagram(db) });
      // Várias conversas por vez: uma empresa com IA lenta não segura o "não respondeu" das outras.
      await emSegundoPlano(enquantoHouver({
        quantos: 8, segundos: 50, maximo: 300,
        pegar: async () => ((await db.rpc("vencidas_do_atendente").throwOnError()).data ?? []) as Vencida[],
        fazer: async (v) => {
          if (!v.numero.startsWith("ig:")) return cobrar(db, { orgId: v.org_id, telefone: v.numero, contactId: v.contact_id });
          const conta = await contaDoInstagram(db, { orgId: v.org_id });
          if (conta) await cobrarNoInstagram(db, conta, { igsid: v.numero.slice(3), contactId: v.contact_id });
        },
      }));
      return json({ ok: true });
    }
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
    if (corpo.acao === "publicacoes") {
      const conta = await contaDoInstagram(db, { orgId: quem.orgId });
      if (!conta) return json({ error: "Conecte o Instagram da empresa em Integrações." }, 400);
      const r = await publicacoesDe(conta);
      return r.ok ? json({ publicacoes: r.publicacoes }) : json({ error: `O Instagram não mostrou as publicações: ${r.erro}` }, 502);
    }
    if (corpo.acao !== "conversar" && corpo.acao !== "escolher") return json({ error: "Ação desconhecida" }, 400);

    const [{ data: propria }, { data: telefonia }, { data: empresa }] = await Promise.all([
      db.from("atendente_secrets").select("anthropic_key").eq("org_id", quem.orgId).maybeSingle(),
      db.from("telefonia_secrets").select("anthropic_key").eq("org_id", quem.orgId).maybeSingle(),
      db.from("organizations").select("name").eq("id", quem.orgId).maybeSingle(),
    ]);
    const chave = propria?.anthropic_key ?? telefonia?.anthropic_key;
    const semIa = await motivoDaTrava(db, quem.orgId, "ia");
    if (semIa) return json({ error: semIa }, 403);
    if (!chave) return json({ error: "Cadastre a chave da IA para testar." }, 400);
    const caminhos = (Array.isArray(corpo.caminhos) ? corpo.caminhos : []).slice(0, 8)
      .map((c: Record<string, unknown>): Caminho => ({ id: texto(c.id, 40), nome: texto(c.nome, 200), quando: texto(c.quando, 500) })).filter((c: Caminho) => c.id);
    // A configuração vem da tela: testa-se o que está desenhado, antes de salvar.
    const config = lerConfig(corpo.config);
    try {
      if (corpo.acao === "escolher") return json({ caminho: await escolherCaminho(chave, { config, pergunta: texto(corpo.pergunta, 4000), resposta: texto(corpo.resposta, 2000), caminhos }) });
      const conversa = (Array.isArray(corpo.conversa) ? corpo.conversa : []).slice(-30)
        .map((f: { quem?: string; texto?: unknown }): FalaDaConversa => ({ quem: f.quem === "cliente" ? "cliente" : "atendente", texto: texto(f.texto, 2000) }))
        .filter((f: FalaDaConversa) => f.texto);
      if (!conversa.length) return json({ error: "Escreva uma mensagem para testar." }, 400);
      const dados = Object.fromEntries(Object.entries((corpo.dados ?? {}) as Record<string, unknown>).slice(0, 40).map(([k, v]) => [k.slice(0, 60), texto(v, 500)]));
      return json(await conversarComIa(chave, {
        config, empresa: empresa?.name ?? "", nome: texto(corpo.nome, 60), conversa, objetivo: texto(corpo.objetivo, 4000), caminhos, dados, jaDisse: texto(corpo.ja_disse, 4000), agora: new Date(),
      }));
    } catch (e) {
      console.error("atendente testar", e instanceof Error ? e.message : e);
      return json({ error: motivoDaIa(e) }, 400);
    }
  } catch (e) {
    console.error("atendente", e instanceof Error ? e.message : e);
    return json({ error: "Não deu para concluir. Tente de novo." }, 500);
  }
});
