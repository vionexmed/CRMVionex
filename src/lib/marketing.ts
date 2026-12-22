/**
 * As contas do relatório de Marketing, sem React nem Supabase: dá para testar com os dados na mão.
 *
 * Duas fontes que não se misturam: o que a PLATAFORMA de anúncio informa (investimento, cliques,
 * leads do anúncio) e o que o CRM registrou (contatos criados, negócios). Os nomes na tela dizem
 * qual é qual.
 */
import { eixoDosDados, type PeriodRange } from "@/lib/periodo-do-relatorio";
import { lerData } from "@/lib/formato";

export type Plataforma = "meta" | "google";
export const NOME_DA_PLATAFORMA: Record<Plataforma, string> = { meta: "Meta Ads", google: "Google Ads" };

export type SituacaoDaCampanha = "ativa" | "pausada" | "problema" | "analise" | "encerrada";
export const NOME_DA_SITUACAO: Record<SituacaoDaCampanha, string> = {
  ativa: "Ativa", pausada: "Pausada", problema: "Com problema", analise: "Em análise", encerrada: "Encerrada",
};

/** O que se soma. As taxas (custo por lead, CTR) saem de `medidas`, nunca de média de médias. */
export type Totais = { investido: number; impressoes: number; cliques: number; leads: number; receita: number };

export type Campanha = Totais & {
  id: string;
  nome: string;
  plataforma: Plataforma;
  /** "Pesquisa", "YouTube": só o Google informa. */
  canal: string | null;
  situacao: SituacaoDaCampanha;
};

/** Linhas como vêm do banco. */
export type LinhaDeCampanha = { id: string; chave: string; name: string; status: string | null; canal?: string | null };
export type LinhaDeResultado = {
  campaign_id: string | null; dia: string;
  spend: number | null; impressions: number | null; clicks: number | null; conversions: number | null; conversion_value?: number | null;
};
export type LinhaDeContato = { created_at: string | null; lead_score: number | null; metadata: unknown };

const n = (v: number | null | undefined) => Number(v) || 0;
export const TOTAIS_ZERADOS: Totais = { investido: 0, impressoes: 0, cliques: 0, leads: 0, receita: 0 };

export function somar(linhas: readonly Totais[]): Totais {
  return linhas.reduce<Totais>((a, b) => ({
    investido: a.investido + b.investido, impressoes: a.impressoes + b.impressoes, cliques: a.cliques + b.cliques,
    leads: a.leads + b.leads, receita: a.receita + b.receita,
  }), TOTAIS_ZERADOS);
}

/** As taxas, e `null` quando não há sobre o que calcular: "custo por lead R$ 0" seria mentira. */
export function medidas(t: Totais) {
  return {
    custoPorLead: t.leads > 0 ? t.investido / t.leads : null,
    ctr: t.impressoes > 0 ? (t.cliques / t.impressoes) * 100 : null,
    custoPorClique: t.cliques > 0 ? t.investido / t.cliques : null,
    custoPorMil: t.impressoes > 0 ? (t.investido / t.impressoes) * 1000 : null,
    retorno: t.receita > 0 && t.investido > 0 ? t.receita / t.investido : null,
  };
}

/** Os nomes do Meta (ACTIVE, CAMPAIGN_PAUSED, ARCHIVED…) e os do Google (ENABLED, REMOVED…). */
export function situacaoDaCampanha(status: string | null): SituacaoDaCampanha {
  const s = (status ?? "").toUpperCase();
  if (/ARCHIVED|DELETED|REMOVED|ENDED/.test(s)) return "encerrada";
  if (/PAUSED/.test(s)) return "pausada";
  if (/ISSUE|DISAPPROVED|REJECTED/.test(s)) return "problema";
  if (/PENDING|PROCESS|REVIEW/.test(s)) return "analise";
  return s === "ACTIVE" || s === "ENABLED" ? "ativa" : "pausada";
}

const CANAL_DO_GOOGLE: Record<string, string> = {
  SEARCH: "Pesquisa", DISPLAY: "Display", VIDEO: "YouTube", SHOPPING: "Shopping",
  PERFORMANCE_MAX: "Performance Max", DEMAND_GEN: "Geração de demanda", MULTI_CHANNEL: "Aplicativo",
};

/**
 * Por onde o contato chegou.
 *
 * O anúncio se reconhece pelo `utm`; a conversa que a pessoa abriu no WhatsApp ou no Instagram,
 * não. Antes "Instagram Direct" contava como Meta Ads, e o anúncio levava o crédito de quem
 * chegou sozinho.
 */
export function canalDoContato(metadata: unknown): string {
  const m = (metadata ?? {}) as Record<string, unknown>;
  const texto = (k: string) => String(m[k] ?? "").trim().toLowerCase();
  const fonte = texto("source");
  const utm = texto("utm_source");
  const meio = texto("utm_medium");
  const organico = /organic|orgânic|social|bio|direct/.test(meio);

  if (fonte === "whatsapp") return "WhatsApp";
  if (fonte === "instagram" || fonte === "instagram direct") return "Instagram";
  if (!organico) {
    if (/google|gads|adwords|youtube/.test(`${utm} ${fonte}`)) return "Google Ads";
    if (/meta|facebook|instagram|(^|[^a-z])(fb|ig)([^a-z]|$)/.test(`${utm} ${fonte}`)) return "Meta Ads";
  }
  if (m.importado_em || /import|csv/.test(fonte)) return "Importação de planilha";
  if (/e-?mail|newsletter/.test(`${utm} ${fonte}`)) return "E-mail";
  if (/indica|referral/.test(`${utm} ${fonte}`)) return "Indicação";
  if (utm || /org[aâ]nic|seo|site|landing|form|web|cadastro/.test(fonte)) return "Site e formulários";
  if (!fonte || fonte === "manual") return "Cadastro manual";
  return "Outras origens";
}

export type DadosDeMarketing = {
  campanhas: Campanha[];
  /** O Google Ads tem campanha sincronizada. */
  temGoogle: boolean;
  eixo: { rotulos: string[]; porMes: boolean };
  investido: Record<Plataforma, number[]>;
  leads: number[];
  totalDeLeads: number;
  origens: { nome: string; valor: number }[];
  funil: { nome: string; valor: number }[];
};

export type FontesDeMarketing = {
  meta: { campanhas: LinhaDeCampanha[]; resultados: LinhaDeResultado[] };
  google: { campanhas: LinhaDeCampanha[]; resultados: LinhaDeResultado[] };
  contatos: LinhaDeContato[];
  visitantes: number;
  negociosAbertos: number;
  negociosGanhos: number;
};

function campanhasDe(plataforma: Plataforma, { campanhas, resultados }: FontesDeMarketing["meta"]): Campanha[] {
  const porCampanha = new Map<string, Totais>();
  for (const r of resultados) {
    if (!r.campaign_id) continue;
    porCampanha.set(r.campaign_id, somar([porCampanha.get(r.campaign_id) ?? TOTAIS_ZERADOS, {
      investido: n(r.spend), impressoes: n(r.impressions), cliques: n(r.clicks), leads: n(r.conversions), receita: n(r.conversion_value),
    }]));
  }
  return campanhas
    .map((c) => ({
      id: `${plataforma}-${c.id}`, nome: c.name || c.chave, plataforma,
      canal: c.canal ? CANAL_DO_GOOGLE[c.canal.toUpperCase()] ?? null : null,
      situacao: situacaoDaCampanha(c.status), ...(porCampanha.get(c.chave) ?? TOTAIS_ZERADOS),
    }))
    // Campanha encerrada há um ano, sem um centavo no período, não é assunto deste relatório.
    .filter((c) => c.situacao === "ativa" || c.investido > 0 || c.impressoes > 0);
}

export function montarMarketing(f: FontesDeMarketing, periodo: PeriodRange, agora: Date = new Date()): DadosDeMarketing {
  const datas = [...f.contatos.map((c) => c.created_at), ...f.meta.resultados.map((r) => r.dia), ...f.google.resultados.map((r) => r.dia)]
    .filter((d): d is string => !!d).map(lerData);
  const eixo = eixoDosDados(periodo, datas, agora);

  const serie = () => eixo.rotulos.map(() => 0);
  const investido = { meta: serie(), google: serie() };
  for (const p of ["meta", "google"] as const) {
    for (const r of f[p].resultados) { const i = eixo.chave(lerData(r.dia)); if (i >= 0) investido[p][i] += n(r.spend); }
  }
  const leads = serie();
  const canais = new Map<string, number>();
  for (const c of f.contatos) {
    if (c.created_at) { const i = eixo.chave(lerData(c.created_at)); if (i >= 0) leads[i]++; }
    const canal = canalDoContato(c.metadata);
    canais.set(canal, (canais.get(canal) ?? 0) + 1);
  }

  return {
    campanhas: [...campanhasDe("meta", f.meta), ...campanhasDe("google", f.google)],
    temGoogle: f.google.campanhas.length > 0,
    eixo: { rotulos: eixo.rotulos, porMes: eixo.porMes },
    investido,
    leads,
    totalDeLeads: f.contatos.length,
    origens: [...canais].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor),
    funil: [
      // Zero visitante quer dizer "o site não tem o rastreamento", não "ninguém entrou".
      ...(f.visitantes > 0 ? [{ nome: "Visitantes do site", valor: f.visitantes }] : []),
      { nome: "Leads", valor: f.contatos.length },
      { nome: "Leads com 70 pontos ou mais", valor: f.contatos.filter((c) => n(c.lead_score) >= 70).length },
      { nome: "Negócios abertos", valor: f.negociosAbertos },
      { nome: "Negócios ganhos", valor: f.negociosGanhos },
    ],
  };
}
