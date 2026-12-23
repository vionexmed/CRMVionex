/**
 * O que o agente consegue ler. Tudo passa pela sessão de quem perguntou: a RLS responde só com o que
 * essa pessoa já vê no CRM. Os totais saem prontos daqui; a IA não soma lista.
 *
 * `org_id` vai em toda consulta mesmo assim, pelo índice.
 */
import { diaDe } from "./texto.ts";

// deno-lint-ignore no-explicit-any
type Qualquer = any;
export type Fonte = { sessao: Qualquer; org: string; agora: Date; nomes: Map<string, string>; etapas: Map<string, { nome: string; funil: string; ordem: number; chance: number }> };
type Entrada = Record<string, unknown>;
export type Ferramenta = { name: string; description: string; input_schema: object; passo: string; fazer: (f: Fonte, e: Entrada) => Promise<unknown> };

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const comoId = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
export const comoDia = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
export const comoTexto = (v: unknown, maximo = 200) => (typeof v === "string" ? v.trim().slice(0, maximo) : "");
const comoNumero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const quantos = (v: unknown, padrao = 10) => Math.min(30, Math.max(1, Math.round(comoNumero(v) ?? padrao)));
const uma = <T extends string>(v: unknown, opcoes: readonly T[], padrao: T): T => (opcoes.includes(v as T) ? v as T : padrao);

/** O começo do dia no Brasil, e o do dia seguinte. */
const inicioDoDia = (dia: string) => `${dia}T00:00:00-03:00`;
const maisDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const fimDoDia = (dia: string) => inicioDoDia(maisDias(dia, 1));
const haDias = (f: Fonte, quando: string | null) => (quando ? Math.max(0, Math.floor((f.agora.getTime() - Date.parse(quando)) / 86_400_000)) : null);
const nome = (c: { first_name?: string | null; last_name?: string | null } | null) => (c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : null);
const resumo = (t: string | null | undefined, n: number) => (t ? t.replace(/\s+/g, " ").trim().slice(0, n) : null);

const TETO = 20_000;
/** O PostgREST corta em 1000 sem avisar, e o total sairia menor. */
async function tudo(montar: () => Qualquer): Promise<Qualquer[]> {
  const linhas: Qualquer[] = [];
  for (let de = 0; de < TETO; de += 1000) {
    const { data } = await montar().order("id").range(de, de + 999).throwOnError();
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
  throw new Error("São registros demais para esta consulta. Use um período menor ou um filtro.");
}

/** Uma condição por palavra: nome e sobrenome moram em colunas separadas. */
// deno-lint-ignore no-explicit-any
function comBusca(q: any, campos: string[], texto: string) {
  for (const p of texto.split(/\s+/).filter(Boolean).slice(0, 6)) {
    const literal = JSON.stringify(p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    q = q.or(campos.map((c) => `${c}.imatch.${literal}`).join(","));
  }
  return q;
}

type Negocio = { id: string; title: string; value: number | null; currency: string | null; status: string | null; stage_id: string | null; owner_id: string | null; close_date: string | null; created_at: string | null; etapa_desde: string | null; probability: number | null; contact_id: string | null; loss_reason_id: string | null };
const COLUNAS = "id, title, value, currency, status, stage_id, owner_id, close_date, created_at, etapa_desde, probability, contact_id, loss_reason_id";

/** Uma soma por moeda: misturar daria um número sem unidade. */
export function somar(negocios: Pick<Negocio, "value" | "currency">[]) {
  const total: Record<string, number> = {};
  for (const n of negocios) total[n.currency ?? "BRL"] = Math.round(((total[n.currency ?? "BRL"] ?? 0) + (Number(n.value) || 0)) * 100) / 100;
  return total;
}

type Grupo = "responsavel" | "mes" | "etapa" | "motivo_da_perda";
/** As mesmas contas do Início: ganho pelo dia do fechamento, e previsão = ganho + aberto × chance até o fim do período. */
export function contarVendas(p: { negocios: Negocio[]; de: string; ate: string; etapas: Fonte["etapas"]; nomes: Fonte["nomes"]; motivos: Map<string, string>; agrupar: Grupo | null }) {
  const { de, ate } = p;
  const dia = (n: Negocio) => n.close_date?.slice(0, 10) ?? "";
  const fechados = p.negocios.filter((n) => n.status !== "open" && dia(n) >= de && dia(n) <= ate);
  const abertos = p.negocios.filter((n) => n.status === "open");
  const chance = (n: Negocio) => Number(n.probability) || p.etapas.get(n.stage_id ?? "")?.chance || 0;
  const contas = (f: Negocio[], a: Negocio[]) => {
    const ganhos = f.filter((n) => n.status === "won"), perdidos = f.filter((n) => n.status === "lost");
    const valor = somar(ganhos);
    return {
      ganhos: { quantidade: ganhos.length, valor },
      perdidos: { quantidade: perdidos.length, valor: somar(perdidos) },
      taxa_de_ganho_pct: f.length ? Math.round((ganhos.length / f.length) * 1000) / 10 : null,
      ticket_medio: ganhos.length ? Object.fromEntries(Object.entries(valor).map(([m, v]) => [m, Math.round(v / ganhos.filter((n) => (n.currency ?? "BRL") === m).length)])) : null,
      em_aberto_agora: { quantidade: a.length, valor: somar(a) },
    };
  };
  const chaveDo = (n: Negocio): string => p.agrupar === "responsavel" ? p.nomes.get(n.owner_id ?? "") ?? "Sem responsável"
    : p.agrupar === "etapa" ? p.etapas.get(n.stage_id ?? "")?.nome ?? "Sem etapa"
    : p.agrupar === "motivo_da_perda" ? p.motivos.get(n.loss_reason_id ?? "") ?? "Sem motivo informado" : dia(n).slice(0, 7);
  let grupos: Record<string, unknown> | undefined;
  if (p.agrupar) {
    const fonte = p.agrupar === "motivo_da_perda" ? fechados.filter((n) => n.status === "lost") : fechados;
    // Quem está aberto não tem mês nem motivo.
    const comAbertos = p.agrupar === "responsavel" || p.agrupar === "etapa" ? abertos : [];
    grupos = Object.fromEntries([...new Set([...fonte, ...comAbertos].map(chaveDo))].sort()
      .map((g) => [g, contas(fonte.filter((n) => chaveDo(n) === g), comAbertos.filter((n) => chaveDo(n) === g))]));
  }
  return {
    periodo: { de, ate }, ...contas(fechados, abertos),
    criados_no_periodo: p.negocios.filter((n) => n.created_at && diaDe(new Date(n.created_at)) >= de && diaDe(new Date(n.created_at)) <= ate).length,
    previsao: somar([...fechados.filter((n) => n.status === "won"),
      ...abertos.filter((n) => dia(n) && dia(n) <= ate).map((n) => ({ ...n, value: ((Number(n.value) || 0) * chance(n)) / 100 }))]),
    ...(grupos ? { grupos } : {}),
  };
}

const negocioParaIa = (f: Fonte, n: Negocio & { contact?: Qualquer }) => ({
  id: n.id, titulo: n.title, valor: n.value, moeda: n.currency ?? "BRL", situacao: { open: "aberto", won: "ganho", lost: "perdido" }[n.status ?? "open"],
  etapa: f.etapas.get(n.stage_id ?? "")?.nome ?? null, etapa_id: n.stage_id, dias_na_etapa: n.status === "open" ? haDias(f, n.etapa_desde) : undefined,
  [n.status === "open" ? "previsao" : "fechado_em"]: n.close_date, responsavel: f.nomes.get(n.owner_id ?? "") ?? null,
  ...("contact" in n ? { contato: n.contact ? { id: n.contact.id, nome: nome(n.contact) } : null } : {}),
});
const atividadeParaIa = (f: Fonte, a: Qualquer) => ({
  titulo: resumo(a.title, 160), tipo: a.type, prazo: a.due_date, feita_em: a.completed_at, responsavel: f.nomes.get(a.user_id ?? "") ?? null, texto: resumo(a.body, 400),
  ...(a.contact ? { contato: { id: a.contact.id, nome: nome(a.contact) } } : {}), ...(a.deal ? { negocio: { id: a.deal.id, titulo: a.deal.title } } : {}),
});

const texto = (description: string) => ({ type: "string", description });
const DIA = (o: string) => texto(`${o}, AAAA-MM-DD`);
const LIMITE = { type: "integer", description: "Quantos trazer, até 30. Padrão 10." };
const objeto = (properties: object, required: string[] = []) => ({ type: "object", additionalProperties: false, properties, required });

export const CONSULTAS: Ferramenta[] = [
  {
    name: "resumo_de_vendas", passo: "Somando as vendas",
    description: "Números de venda de um período, já calculados: ganhos, perdidos, taxa de ganho, ticket médio, negócios criados, o que está em aberto agora, previsão e a meta mensal da empresa. São as mesmas contas do Início. Para comparar períodos, chame uma vez para cada um.",
    input_schema: objeto({ de: DIA("Primeiro dia"), ate: DIA("Último dia"), responsavel_id: texto("Só desta pessoa"), funil_id: texto("Só deste funil"), agrupar_por: { type: "string", enum: ["responsavel", "mes", "etapa", "motivo_da_perda"] } }, ["de", "ate"]),
    fazer: async (f, e) => {
      const de = comoDia(e.de), ate = comoDia(e.ate);
      if (!de || !ate || de > ate) throw new Error("Período inválido.");
      const dono = comoId(e.responsavel_id), funil = comoId(e.funil_id);
      const agrupar = (["responsavel", "mes", "etapa", "motivo_da_perda"] as const).find((g) => g === e.agrupar_por) ?? null;
      const [negocios, meta, motivos] = await Promise.all([
        // Só o que pode contar: aberto, fechado no período ou criado nele.
        tudo(() => {
          const q = f.sessao.from("deals").select(COLUNAS).eq("org_id", f.org)
            .or(`status.eq.open,and(close_date.gte.${de},close_date.lte.${ate}),and(created_at.gte.${inicioDoDia(de)},created_at.lt.${fimDoDia(ate)})`);
          return dono ? q.eq("owner_id", dono) : q;
        }) as Promise<Negocio[]>,
        f.sessao.from("organizations").select("meta_mensal").eq("id", f.org).maybeSingle(),
        f.sessao.from("loss_reasons").select("id, label").eq("org_id", f.org),
      ]);
      const doFunil = funil ? negocios.filter((n) => f.etapas.get(n.stage_id ?? "")?.funil === funil) : negocios;
      return { ...contarVendas({ negocios: doFunil, de, ate, etapas: f.etapas, nomes: f.nomes, motivos: new Map((motivos.data ?? []).map((m: Qualquer) => [m.id, m.label])), agrupar }), meta_mensal_da_empresa: Number(meta.data?.meta_mensal) || null };
    },
  },
  {
    name: "buscar_negocios", passo: "Procurando negócios",
    description: "Lista negócios com filtros. Traz também o total e o valor de TODOS os que casam, mesmo os que não couberam na lista. `dias_na_etapa` diz há quanto tempo o negócio está parado.",
    input_schema: objeto({
      texto: texto("Parte do título"), contato_id: texto("Só deste contato"), situacao: { type: "string", enum: ["aberto", "ganho", "perdido", "todos"], description: "Padrão: aberto" },
      etapa_id: texto("Só nesta etapa"), funil_id: texto("Só neste funil"), responsavel_id: texto("Só desta pessoa"), parado_ha_dias: { type: "integer", description: "Na mesma etapa há pelo menos tantos dias" },
      valor_minimo: { type: "number" }, de: DIA("Previsão (aberto) ou fechamento (ganho e perdido) a partir de"), ate: DIA("Previsão ou fechamento até"),
      ordenar: { type: "string", enum: ["valor", "parado", "previsao", "recentes"], description: "Padrão: valor" }, limite: LIMITE,
    }),
    fazer: async (f, e) => {
      const situacao = uma(e.situacao, ["aberto", "ganho", "perdido", "todos"], "aberto");
      const ordem = uma(e.ordenar, ["valor", "parado", "previsao", "recentes"], "valor");
      const de = comoDia(e.de), ate = comoDia(e.ate), funil = comoId(e.funil_id), minimo = comoNumero(e.valor_minimo), parado = comoNumero(e.parado_ha_dias);
      const achados = (await tudo(() => {
        let q = comBusca(f.sessao.from("deals").select(`${COLUNAS}, contact:contacts!deals_contact_id_fkey(id, first_name, last_name)`).eq("org_id", f.org), ["title"], comoTexto(e.texto));
        if (situacao !== "todos") q = q.eq("status", { aberto: "open", ganho: "won", perdido: "lost" }[situacao]);
        for (const [coluna, v] of [["contact_id", e.contato_id], ["stage_id", e.etapa_id], ["owner_id", e.responsavel_id]] as const) if (comoId(v)) q = q.eq(coluna, v);
        if (minimo !== null) q = q.gte("value", minimo);
        if (de) q = q.gte("close_date", de);
        if (ate) q = q.lte("close_date", ate);
        if (parado !== null) q = q.lte("etapa_desde", new Date(f.agora.getTime() - parado * 86_400_000).toISOString());
        return q;
      }) as Negocio[]).filter((n) => !funil || f.etapas.get(n.stage_id ?? "")?.funil === funil);
      const CHAVE: Record<typeof ordem, (n: Negocio) => number> = {
        valor: (n) => -(Number(n.value) || 0), parado: (n) => Date.parse(n.etapa_desde ?? "") || Infinity,
        previsao: (n) => Date.parse(n.close_date ?? "") || Infinity, recentes: (n) => -(Date.parse(n.created_at ?? "") || 0),
      };
      const emOrdem = [...achados].sort((a, b) => { const x = CHAVE[ordem](a), y = CHAVE[ordem](b); return x === y ? 0 : x - y; });
      return { total: achados.length, valor_total: somar(achados), negocios: emOrdem.slice(0, quantos(e.limite)).map((n) => negocioParaIa(f, n)) };
    },
  },
  {
    name: "buscar_contatos", passo: "Procurando contatos",
    description: "Lista pessoas (leads e clientes) com filtros, e o total das que casam. `ultimo_contato` é a última atividade, mensagem ou e-mail.",
    input_schema: objeto({
      texto: texto("Parte do nome, e-mail ou telefone"), empresa_id: texto("Só desta empresa"), estagio: { type: "string", enum: ["lead", "contacted", "qualified", "opportunity", "customer", "disqualified"], description: "lead novo, contatado, qualificado, em negociação, cliente, desqualificado" },
      responsavel_id: texto("Só desta pessoa"), sem_responsavel: { type: "boolean" }, sem_contato_ha_dias: { type: "integer", description: "Sem contato há pelo menos tantos dias, ou nunca" },
      criado_de: DIA("Cadastrado a partir de"), criado_ate: DIA("Cadastrado até"), ordenar: { type: "string", enum: ["recentes", "sem_contato"], description: "Padrão: recentes" }, limite: LIMITE,
    }),
    fazer: async (f, e) => {
      let q = f.sessao.from("contatos_com_ultimo_contato").select("id, first_name, last_name, title, email, phone, lifecycle_stage, owner_id, company_id, created_at, ultimo_contato", { count: "exact" }).eq("org_id", f.org);
      q = comBusca(q, ["first_name", "last_name", "email", "phone"], comoTexto(e.texto));
      if (comoId(e.empresa_id)) q = q.eq("company_id", e.empresa_id);
      if (e.sem_responsavel === true) q = q.is("owner_id", null);
      else if (comoId(e.responsavel_id)) q = q.eq("owner_id", e.responsavel_id);
      const estagio = ["lead", "contacted", "qualified", "opportunity", "customer", "disqualified"].find((x) => x === e.estagio);
      if (estagio) q = q.eq("lifecycle_stage", estagio);
      const dias = comoNumero(e.sem_contato_ha_dias);
      if (dias !== null) q = q.or(`ultimo_contato.is.null,ultimo_contato.lt.${new Date(f.agora.getTime() - dias * 86_400_000).toISOString()}`);
      const de = comoDia(e.criado_de), ate = comoDia(e.criado_ate);
      if (de) q = q.gte("created_at", inicioDoDia(de));
      if (ate) q = q.lt("created_at", fimDoDia(ate));
      q = e.ordenar === "sem_contato" ? q.order("ultimo_contato", { ascending: true, nullsFirst: true }) : q.order("created_at", { ascending: false });
      const { data, count } = await q.order("id").limit(quantos(e.limite)).throwOnError();
      return {
        total: count, contatos: data.map((c: Qualquer) => ({
          id: c.id, nome: nome(c), cargo: c.title, email: c.email, telefone: c.phone, estagio: c.lifecycle_stage, empresa_id: c.company_id,
          responsavel: f.nomes.get(c.owner_id ?? "") ?? null, cadastrado_em: c.created_at, ultimo_contato: c.ultimo_contato, dias_sem_contato: haDias(f, c.ultimo_contato),
        })),
      };
    },
  },
  {
    name: "buscar_empresas", passo: "Procurando empresas",
    description: "Procura empresas clientes pelo nome ou segmento.",
    input_schema: objeto({ texto: texto("Parte do nome ou do segmento"), limite: LIMITE }),
    fazer: async (f, e) => {
      const { data, count } = await comBusca(f.sessao.from("companies").select("id, name, industry, size, website, owner_id", { count: "exact" }).eq("org_id", f.org), ["name", "industry"], comoTexto(e.texto))
        .order("name").limit(quantos(e.limite)).throwOnError();
      return { total: count, empresas: data.map((c: Qualquer) => ({ id: c.id, nome: c.name, segmento: c.industry, tamanho: c.size, site: c.website, responsavel: f.nomes.get(c.owner_id ?? "") ?? null })) };
    },
  },
  {
    name: "ver_ficha", passo: "Abrindo a ficha",
    description: "Tudo sobre UM contato, empresa ou negócio: dados, negócios, atividades, orçamentos e as últimas mensagens e e-mails. Use para resumir, preparar uma conversa ou decidir o próximo passo.",
    input_schema: objeto({ tipo: { type: "string", enum: ["contato", "empresa", "negocio"] }, id: texto("O id do registro") }, ["tipo", "id"]),
    fazer: async (f, e) => {
      const id = comoId(e.id), tipo = uma(e.tipo, ["contato", "empresa", "negocio"], "contato");
      if (!id) throw new Error("Falta o id do registro.");
      const de = (t: string, colunas: string) => f.sessao.from(t).select(colunas).eq("org_id", f.org);
      const { data: r } = await (tipo === "contato" ? de("contacts", "id, first_name, last_name, title, email, phone, lifecycle_stage, owner_id, created_at, company:companies!contacts_company_id_fkey(id, name)")
        : tipo === "empresa" ? de("companies", "id, name, industry, size, website, owner_id, created_at")
        : de("deals", `${COLUNAS}, loss_reason, contact:contacts!deals_contact_id_fkey(id, first_name, last_name, email, phone), company:companies!deals_company_id_fkey(id, name)`)).eq("id", id).maybeSingle().throwOnError();
      if (!r) throw new Error("Registro não encontrado.");
      const coluna = { contato: "contact_id", empresa: "company_id", negocio: "deal_id" }[tipo];
      // A conversa é da pessoa: num negócio, é a do contato dele.
      const pessoa = tipo === "contato" ? id : tipo === "negocio" ? r.contact_id : null;
      const nada = { data: [] as Qualquer[] };
      const [negocios, atividades, orcamentos, mensagens, emails] = await Promise.all([
        tipo === "negocio" ? nada : de("deals", COLUNAS).eq(coluna, id).order("created_at", { ascending: false }).limit(10).throwOnError(),
        de("activities", "title, type, due_date, completed_at, user_id, body").eq(coluna, id).order("created_at", { ascending: false }).limit(15).throwOnError(),
        de("orcamentos", "id, numero, titulo, status, valido_ate, enviado_em, visto_em").eq(coluna, id).order("created_at", { ascending: false }).limit(5).throwOnError(),
        pessoa ? de("mensagens_do_atendimento", "canal, direction, body, message_type, created_at").eq("contact_id", pessoa).order("created_at", { ascending: false }).limit(20).throwOnError() : nada,
        pessoa ? de("emails", "subject, direction, sent_at, snippet").eq("contact_id", pessoa).order("created_at", { ascending: false }).limit(5) : nada,
      ]);
      return {
        [tipo]: tipo === "negocio" ? { ...negocioParaIa(f, r), motivo_da_perda: r.loss_reason, empresa: r.company }
          : { id: r.id, nome: tipo === "empresa" ? r.name : nome(r), responsavel: f.nomes.get(r.owner_id ?? "") ?? null, cadastrado_em: r.created_at, ...(tipo === "empresa" ? { segmento: r.industry, tamanho: r.size, site: r.website } : { cargo: r.title, email: r.email, telefone: r.phone, estagio: r.lifecycle_stage, empresa: r.company }) },
        ...(tipo === "negocio" ? {} : { negocios: negocios.data.map((n: Negocio) => negocioParaIa(f, n)) }),
        atividades: atividades.data.map((a: Qualquer) => atividadeParaIa(f, a)),
        orcamentos: orcamentos.data.map((o: Qualquer) => ({ id: o.id, numero: o.numero, titulo: o.titulo, situacao: o.status, valido_ate: o.valido_ate, enviado_em: o.enviado_em, visto_pelo_cliente_em: o.visto_em })),
        mensagens: mensagens.data.reverse().map((m: Qualquer) => ({ canal: m.canal, de: m.direction === "inbound" ? "cliente" : "equipe", quando: m.created_at, texto: resumo(m.body, 500) ?? `(${m.message_type})` })),
        emails: (emails.data ?? []).map((m: Qualquer) => ({ de: m.direction === "inbound" ? "cliente" : "equipe", assunto: resumo(m.subject, 160), trecho: resumo(m.snippet, 240), quando: m.sent_at })),
      };
    },
  },
  {
    name: "buscar_atividades", passo: "Olhando a agenda",
    description: "Tarefas, ligações, reuniões e e-mails agendados ou feitos, com o total.",
    input_schema: objeto({
      situacao: { type: "string", enum: ["atrasadas", "hoje", "proximas", "feitas"], description: "`feitas` conta pela data de conclusão" }, responsavel_id: texto("Só desta pessoa"),
      tipo: { type: "string", enum: ["task", "call", "meeting", "email", "note"] }, de: DIA("Só com `proximas` e `feitas`: a partir de"), ate: DIA("Só com `proximas` e `feitas`: até"), limite: LIMITE,
    }, ["situacao"]),
    fazer: async (f, e) => {
      const situacao = uma(e.situacao, ["atrasadas", "hoje", "proximas", "feitas"], "hoje");
      const hoje = diaDe(f.agora), de = comoDia(e.de), ate = comoDia(e.ate);
      let q = f.sessao.from("activities").select("title, type, due_date, completed_at, user_id, body, contact:contacts!activities_contact_id_fkey(id, first_name, last_name), deal:deals!activities_deal_id_fkey(id, title)", { count: "exact" }).eq("org_id", f.org);
      const coluna = situacao === "feitas" ? "completed_at" : "due_date";
      if (situacao === "feitas") q = q.not("completed_at", "is", null);
      else q = q.is("completed_at", null);
      if (situacao === "atrasadas") q = q.lt("due_date", f.agora.toISOString());
      else if (situacao === "hoje") q = q.gte("due_date", inicioDoDia(hoje)).lt("due_date", fimDoDia(hoje));
      else {
        if (de || situacao === "proximas") q = q.gte(coluna, de ? inicioDoDia(de) : f.agora.toISOString());
        if (ate) q = q.lt(coluna, fimDoDia(ate));
      }
      if (comoId(e.responsavel_id)) q = q.eq("user_id", e.responsavel_id);
      const tipo = ["task", "call", "meeting", "email", "note"].find((t) => t === e.tipo);
      if (tipo) q = q.eq("type", tipo);
      const { data, count } = await q.order(coluna, { ascending: situacao !== "feitas" }).limit(quantos(e.limite)).throwOnError();
      return { total: count, atividades: data.map((a: Qualquer) => atividadeParaIa(f, a)) };
    },
  },
  {
    name: "conversas_esperando", passo: "Vendo quem espera resposta",
    description: "Quem escreveu no WhatsApp ou no Instagram nos últimos 30 dias e ainda espera resposta da equipe, de quem espera há mais tempo para o mais recente.",
    input_schema: objeto({ responsavel_id: texto("Só dos contatos desta pessoa"), limite: LIMITE }),
    fazer: async (f, e) => {
      const desde = new Date(f.agora.getTime() - 30 * 86_400_000).toISOString();
      const lidas: Qualquer[] = [];
      for (let de = 0; de < 3000; de += 1000) {
        const { data } = await f.sessao.from("mensagens_do_atendimento").select("canal, contact_id, de, para, direction, body, message_type, created_at, automatica")
          .eq("org_id", f.org).gte("created_at", desde).order("created_at", { ascending: false }).range(de, de + 999).throwOnError();
        lidas.push(...data);
        if (data.length < 1000) break;
      }
      const esperando = quemEspera(lidas);
      const ids = [...new Set(esperando.map((c) => c.contato).filter(Boolean))].slice(0, 200);
      const { data: contatos } = ids.length ? await f.sessao.from("contacts").select("id, first_name, last_name, owner_id").eq("org_id", f.org).in("id", ids).throwOnError() : { data: [] };
      const porId = new Map<string, Qualquer>(contatos.map((c: Qualquer) => [c.id, c]));
      const dono = comoId(e.responsavel_id);
      const lista = esperando.filter((c) => !dono || porId.get(c.contato ?? "")?.owner_id === dono);
      return {
        total: lista.length, conversas: lista.slice(0, quantos(e.limite)).map((c) => {
          const p = porId.get(c.contato ?? "");
          return { canal: c.canal, contato: p ? { id: p.id, nome: nome(p) } : { nome: "não cadastrado", endereco: c.endereco }, responsavel: f.nomes.get(p?.owner_id ?? "") ?? null, espera_desde: c.desde, horas_esperando: Math.round((f.agora.getTime() - Date.parse(c.desde)) / 3_600_000), ultima_mensagem: resumo(c.texto, 240) };
        }),
      };
    },
  },
  {
    name: "buscar_orcamentos", passo: "Procurando orçamentos",
    description: "Orçamentos, com situação, total e se o cliente já abriu.",
    input_schema: objeto({ situacao: { type: "string", enum: ["rascunho", "enviado", "aprovado", "recusado"] }, texto: texto("Parte do título"), contato_id: texto("Só deste contato"), negocio_id: texto("Só deste negócio"), limite: LIMITE }),
    fazer: async (f, e) => {
      let q = comBusca(f.sessao.from("orcamentos").select("id, numero, titulo, status, moeda, desconto, valido_ate, enviado_em, visto_em, visualizacoes, motivo_recusa, owner_id, contact:contacts!orcamentos_contact_id_fkey(id, first_name, last_name), itens:orcamento_itens(quantidade, preco_unit, desconto)", { count: "exact" }).eq("org_id", f.org), ["titulo"], comoTexto(e.texto));
      const situacao = ["rascunho", "enviado", "aprovado", "recusado"].find((s) => s === e.situacao);
      if (situacao) q = q.eq("status", situacao);
      if (comoId(e.contato_id)) q = q.eq("contact_id", e.contato_id);
      if (comoId(e.negocio_id)) q = q.eq("deal_id", e.negocio_id);
      const { data, count } = await q.order("numero", { ascending: false }).limit(quantos(e.limite)).throwOnError();
      return {
        total: count, orcamentos: data.map((o: Qualquer) => ({
          id: o.id, numero: o.numero, titulo: o.titulo, situacao: o.status, total: totalDoOrcamento(o.itens, o.desconto), moeda: o.moeda, valido_ate: o.valido_ate, enviado_em: o.enviado_em,
          visto_pelo_cliente_em: o.visto_em, vezes_aberto: o.visualizacoes, motivo_da_recusa: resumo(o.motivo_recusa, 200), responsavel: f.nomes.get(o.owner_id ?? "") ?? null, contato: o.contact ? { id: o.contact.id, nome: nome(o.contact) } : null,
        })),
      };
    },
  },
  {
    name: "buscar_produtos", passo: "Olhando o catálogo",
    description: "Produtos e serviços ativos do catálogo, com id e preço. Use antes de propor um orçamento.",
    input_schema: objeto({ texto: texto("Parte do nome, da categoria ou da descrição"), limite: LIMITE }),
    fazer: async (f, e) => {
      const { data, count } = await comBusca(f.sessao.from("produtos").select("id, nome, categoria, preco, moeda, unidade, tipo_cobranca, descricao", { count: "exact" }).eq("org_id", f.org).eq("ativo", true), ["nome", "categoria", "descricao"], comoTexto(e.texto))
        .order("nome").limit(quantos(e.limite, 20)).throwOnError();
      return { total: count, produtos: data.map((p: Qualquer) => ({ ...p, descricao: resumo(p.descricao, 160) })) };
    },
  },
  {
    name: "numeros_do_atendimento", passo: "Medindo o atendimento",
    description: "Números de prospecção e atendimento de um período, os mesmos de Relatórios: leads recebidos, abordagens, taxa e tempo de resposta (minutos), reuniões, oportunidades. Com `por_responsavel`, também por pessoa.",
    input_schema: objeto({ de: DIA("Primeiro dia"), ate: DIA("Último dia"), por_responsavel: { type: "boolean" } }, ["de", "ate"]),
    fazer: async (f, e) => {
      const de = comoDia(e.de), ate = comoDia(e.ate);
      if (!de || !ate || de > ate) throw new Error("Período inválido.");
      const p = { _org_id: f.org, _from: inicioDoDia(de), _to: fimDoDia(ate) };
      const [geral, pessoas] = await Promise.all([f.sessao.rpc("sdr_metrics", p).throwOnError(), e.por_responsavel === true ? f.sessao.rpc("sdr_by_owner", p).throwOnError() : null]);
      return { periodo: { de, ate }, ...(geral.data?.[0] ?? {}), ...(pessoas ? { por_responsavel: pessoas.data } : {}) };
    },
  },
];

/** A mesma conta de `orcamento-calculo.ts`, da tela. */
export function totalDoOrcamento(itens: { quantidade: number; preco_unit: number; desconto: number }[] | null, desconto: number): number {
  const subtotal = (itens ?? []).reduce((s, i) => s + Math.max(0, Number(i.quantidade) * Number(i.preco_unit) - Number(i.desconto)), 0);
  return Math.round(Math.max(0, subtotal - Number(desconto)) * 100) / 100;
}

const SO_AVISO = ["mensagem", "equipe"];
type Lida = { canal: string; contact_id: string | null; de: string | null; para: string | null; direction: string; body: string | null; message_type: string; created_at: string; automatica?: string | null };
/** A regra de "aguardando" do Atendimento: a última palavra foi da pessoa, ou do fluxo só avisando. */
export function quemEspera(lidas: Lida[]) {
  const conversas = new Map<string, { canal: string; contato: string | null; endereco: string; aguardando: boolean; desde: string; texto: string | null }>();
  for (const m of [...lidas].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const entrada = m.direction === "inbound";
    const endereco = (entrada ? m.de : m.para) ?? "";
    const chave = `${m.canal}:${m.contact_id ?? endereco}`;
    const c = conversas.get(chave) ?? { canal: m.canal, contato: m.contact_id, endereco, aguardando: false, desde: m.created_at, texto: null };
    const aguardando: boolean = entrada || (c.aguardando && SO_AVISO.includes(m.automatica ?? ""));
    // Espera desde a PRIMEIRA mensagem sem resposta.
    conversas.set(chave, { ...c, desde: aguardando && c.aguardando ? c.desde : m.created_at, aguardando, texto: entrada ? m.body ?? `(${m.message_type})` : c.texto });
  }
  return [...conversas.values()].filter((c) => c.aguardando).sort((a, b) => a.desde.localeCompare(b.desde));
}
