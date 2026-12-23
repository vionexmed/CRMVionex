/**
 * A IA que ajuda quem atende: lê a conversa aberta e devolve uma resposta para a pessoa revisar.
 *
 * Nada é enviado nem gravado daqui. Tudo o que ela lê passa pela sessão de quem pediu, então a RLS
 * garante que é da empresa dela; a sessão do servidor só busca as instruções da empresa, a chave e conta o uso.
 */
import { chamar, TONS } from "../_shared/atendente/ia.ts";
import { lerConfig } from "../_shared/atendente/regras.ts";
import { FORMATO, instrucoes, JEITOS, lerAjuda, pedido, type Contexto, type Jeito } from "../_shared/assistente/pedido.ts";
import { comIa } from "../_shared/assistente/uso.ts";
import { cors, entrar, json } from "../_shared/telefonia/resposta.ts";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const id = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sessao, db, quem } = await entrar(req);
    if (!quem.ok) return json({ error: quem.erro }, quem.status);
    const org = quem.orgId;
    const corpo = await req.json().catch(() => ({}));
    const jeito: Jeito = JEITOS.includes(corpo.jeito) ? corpo.jeito : "sugerir";
    const canal: Contexto["canal"] = corpo.canal === "instagram" ? "instagram" : "whatsapp";
    const rascunho = typeof corpo.rascunho === "string" ? corpo.rascunho.trim().slice(0, 4000) : "";
    const contato = id(corpo.contato);
    const ids = (Array.isArray(corpo.mensagens) ? corpo.mensagens : []).map(id).filter(Boolean).slice(-40);
    if (!ids.length) return json({ error: "Esta conversa ainda não tem mensagens." }, 400);

    const nada = Promise.resolve({ data: null });
    const [mensagens, ficha, negocios, orcamentos, atividades, produtos, perfil, atendente, empresa] = await Promise.all([
      sessao.from("mensagens_do_atendimento").select("direction, body, message_type, created_at, status")
        .eq("org_id", org).eq("canal", canal).in("id", ids).order("created_at", { ascending: true }).throwOnError(),
      contato ? sessao.from("contacts").select("first_name, last_name, title, company:companies(name)").eq("org_id", org).eq("id", contato).maybeSingle().throwOnError() : nada,
      contato ? sessao.from("deals").select("title, value, currency, status, close_date, stage:pipeline_stages(name)")
        .eq("org_id", org).eq("contact_id", contato).order("created_at", { ascending: false }).limit(5).throwOnError() : nada,
      contato ? sessao.from("orcamentos").select("numero, titulo, status, valido_ate")
        .eq("org_id", org).eq("contact_id", contato).order("created_at", { ascending: false }).limit(3).throwOnError() : nada,
      contato ? sessao.from("activities").select("title, body, due_date, completed_at")
        .eq("org_id", org).eq("contact_id", contato).order("created_at", { ascending: false }).limit(8).throwOnError() : nada,
      sessao.from("produtos").select("nome, preco, moeda, unidade, tipo_cobranca, descricao").eq("org_id", org).eq("ativo", true).order("nome").limit(60).throwOnError(),
      sessao.from("profiles").select("name").eq("id", quem.userId).maybeSingle(),
      db.from("atendentes").select("config").eq("org_id", org).maybeSingle(),
      db.from("organizations").select("name").eq("id", org).maybeSingle(),
    ]);
    // deno-lint-ignore no-explicit-any
    const linhas = (r: { data: unknown }) => (r.data ?? []) as any[];
    // O que falhou no envio o cliente não leu.
    const lidas = linhas(mensagens).filter((m) => m.status !== "failed");
    if (!lidas.length) return json({ error: "Conversa não encontrada nesta empresa." }, 404);

    const { ia } = lerConfig(atendente.data?.config);
    // deno-lint-ignore no-explicit-any
    const c = ficha.data as any;
    const contexto: Contexto = {
      empresa: empresa.data?.name ?? "", canal, agora: new Date(), jeito: rascunho ? jeito : "sugerir", rascunho, quemAtende: perfil.data?.name ?? "",
      tom: TONS[ia.tom], sobre: ia.sobre, regras: ia.regras, perguntas: ia.perguntas,
      contato: c ? { nome: [c.first_name, c.last_name].filter(Boolean).join(" "), cargo: c.title, empresa: c.company?.name ?? null } : null,
      mensagens: lidas,
      negocios: linhas(negocios).map((n) => ({ titulo: n.title, valor: n.value, moeda: n.currency, etapa: n.stage?.name ?? null, situacao: n.status, previsao: n.status === "open" ? n.close_date : null })),
      orcamentos: linhas(orcamentos).map((o) => ({ numero: o.numero, titulo: o.titulo, situacao: o.status, validade: o.valido_ate })),
      atividades: linhas(atividades).map((a) => ({ titulo: a.title, texto: a.body, prazo: a.due_date, feita: a.completed_at })),
      produtos: linhas(produtos).map((p) => ({ nome: p.nome, preco: p.preco, moeda: p.moeda, unidade: p.unidade, cobranca: p.tipo_cobranca, descricao: p.descricao })),
    };

    const feito = await comIa(db, org, async (chave) =>
      lerAjuda(await chamar(chave, "melhor", { system: instrucoes(contexto), pedido: pedido(contexto), formato: FORMATO, tokens: 8000 }), canal));
    return feito.ok ? json(feito.valor) : json({ error: feito.erro }, feito.status);
  } catch (e) {
    console.error("assistente", e instanceof Error ? e.message : e);
    return json({ error: "Não foi possível ler esta conversa. Tente de novo." }, 500);
  }
});
