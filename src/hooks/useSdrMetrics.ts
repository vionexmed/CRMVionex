/**
 * Métricas do painel de SDR.
 *
 * O painel é COMPARTILHADO — todos veem os números da empresa — enquanto as
 * linhas (contato, e-mail, conversa de WhatsApp) são privadas por pessoa via
 * RLS. As duas coisas juntas só são possíveis porque este hook não lê tabela:
 * ele chama a função `sdr_metrics`, que é SECURITY DEFINER e devolve apenas
 * números. Nenhuma linha, nenhum identificador, nada de quem é o quê.
 *
 * Contrato de valor:
 *  - number → valor real.
 *  - null   → não calculável: o período não tem dado para uma razão/média. Nunca devolvemos
 *             0 para "não sei" — 0 é um zero de verdade.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";

// ── Período ───────────────────────────────────────────────────────────────────
// Vocabulário próprio (superset do PeriodFilter de reports/types.ts): um painel
// de SDR precisa de "hoje" e "esta semana", e precisa do período ANTERIOR para
// a comparação — que getPeriodRange não fornece.
export type SdrPeriod =
  | "today" | "this_week" | "this_month" | "last_month"
  | "this_quarter" | "this_year" | "all";

export const SDR_PERIOD_LABELS: Record<SdrPeriod, string> = {
  today: "Hoje",
  this_week: "Esta semana",
  this_month: "Este mês",
  last_month: "Mês passado",
  this_quarter: "Este trimestre",
  this_year: "Este ano",
  all: "Todo o período",
};

/** Intervalo semiaberto [start, end) — evita perder o último dia do período. */
export type Range = { start: Date | null; end: Date | null };

/** Soma dias pelo CALENDÁRIO: por milissegundos, o dia da virada do horário de verão tem 23 ou 25 horas. */
const somarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function getSdrRanges(period: SdrPeriod, now: Date = new Date()): { current: Range; previous: Range | null } {
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (period) {
    case "today": {
      const start = startOfDay(now);
      const end = somarDias(start, 1);
      return { current: { start, end }, previous: { start: somarDias(start, -1), end: start } };
    }
    case "this_week": {
      // Semana comercial começa na segunda-feira.
      const offsetToMonday = (now.getDay() + 6) % 7;
      const start = startOfDay(new Date(y, m, now.getDate() - offsetToMonday));
      const end = somarDias(start, 7);
      return { current: { start, end }, previous: { start: somarDias(start, -7), end: start } };
    }
    case "this_month": {
      const start = new Date(y, m, 1);
      return { current: { start, end: new Date(y, m + 1, 1) }, previous: { start: new Date(y, m - 1, 1), end: start } };
    }
    case "last_month": {
      const start = new Date(y, m - 1, 1);
      return { current: { start, end: new Date(y, m, 1) }, previous: { start: new Date(y, m - 2, 1), end: start } };
    }
    case "this_quarter": {
      const q = Math.floor(m / 3) * 3;
      const start = new Date(y, q, 1);
      return { current: { start, end: new Date(y, q + 3, 1) }, previous: { start: new Date(y, q - 3, 1), end: start } };
    }
    case "this_year": {
      const start = new Date(y, 0, 1);
      return { current: { start, end: new Date(y + 1, 0, 1) }, previous: { start: new Date(y - 1, 0, 1), end: start } };
    }
    default:
      // "Todo o período" não tem período anterior com que comparar.
      return { current: { start: null, end: null }, previous: null };
  }
}

/**
 * Com o que o período é comparado. "anterior" é o de sempre (setembro contra
 * outubro); "ano_anterior" tira a sazonalidade (outubro contra outubro); e
 * "nenhuma" desliga a variação em vez de mostrar uma que a pessoa não pediu.
 */
export type SdrComparacao = "anterior" | "ano_anterior" | "nenhuma";

/** Mesmo calendário um ano antes; null quando não há o que comparar. */
export function rangeDeComparacao(period: SdrPeriod, comparacao: SdrComparacao, now: Date = new Date()): Range | null {
  const { current, previous } = getSdrRanges(period, now);
  if (comparacao === "nenhuma") return null;
  if (comparacao === "anterior" || !current.start || !current.end) return previous;
  const umAnoAntes = (d: Date) => new Date(d.getFullYear() - 1, d.getMonth(), d.getDate());
  const start = umAnoAntes(current.start);
  const end = umAnoAntes(current.end);
  // 29 de fevereiro cai em 1º de março, e o dia seguinte também: sem isto o
  // intervalo sairia vazio.
  return { start, end: end > start ? end : somarDias(start, 1) };
}

/**
 * O trecho da comparação que já passou no período atual: em 22 de dezembro, às
 * 15h, dezembro se compara com 1 a 22 de novembro, até as 15h.
 *
 * Contra o mês anterior INTEIRO, todo começo de mês parecia um desastre (três
 * dias contra trinta) e a variação só ficava certa no último dia.
 */
export function rangeAteAgora(period: SdrPeriod, comparacao: SdrComparacao, now: Date = new Date()): Range | null {
  const base = rangeDeComparacao(period, comparacao, now);
  const { current } = getSdrRanges(period, now);
  if (!base?.start || !base.end || !current.start || !current.end || now >= current.end) return base;
  const dias = Math.round((startOfDay(now).getTime() - current.start.getTime()) / 86_400_000);
  const ate = somarDias(base.start, dias);
  ate.setHours(now.getHours(), now.getMinutes(), now.getSeconds());
  return { start: base.start, end: ate < base.end ? ate : base.end };
}

// ── Métricas ──────────────────────────────────────────────────────────────────
export type MetricKey =
  | "leadsRecebidos"
  | "abordagens"
  | "taxaEntrega"
  | "taxaResposta"
  | "conversasIniciadas"
  | "reunioes"
  | "oportunidades"
  | "vendasSdr"
  | "tempoRespostaMin"
  | "aguardandoHumano"
  | "leadsWhatsapp";

export type MetricValue = { value: number | null; previous: number | null };

export type SdrMetrics = {
  metrics: Record<MetricKey, MetricValue>;
  /**
   * Contatos DISTINTOS abordados nos três canais, no período.
   *
   * Fica fora de `metrics` de propósito: não é um tile próprio, é o segundo
   * número do card de abordagens. Virar MetricKey exigiria rótulo, ícone,
   * comparação com período anterior e lugar na grade -- tudo para um número que
   * só existe ao lado de outro.
   */
  pessoasAbordadas: number | null;
};

/** Fila do momento — o valor é "agora", então não há período anterior. */
const SEM_COMPARACAO: MetricKey[] = ["aguardandoHumano"];

/** Retorno da função sdr_metrics, em snake_case como vem do banco. */
type SdrMetricsRow = {
  leads_recebidos: number;
  abordagens: number;
  /** Contatos DISTINTOS abordados nos três canais. Ver o card de abordagens. */
  pessoas_abordadas: number;
  taxa_entrega: number | null;
  taxa_resposta: number | null;
  conversas_iniciadas: number;
  reunioes: number;
  oportunidades: number;
  vendas_sdr: number;
  tempo_resposta_min: number | null;
  aguardando_humano: number;
  leads_whatsapp: number;
};

/** De-para entre a chave do tile e a coluna devolvida pela função. */
const COLUNA: Partial<Record<MetricKey, keyof SdrMetricsRow>> = {
  leadsRecebidos: "leads_recebidos",
  abordagens: "abordagens",
  taxaEntrega: "taxa_entrega",
  taxaResposta: "taxa_resposta",
  conversasIniciadas: "conversas_iniciadas",
  reunioes: "reunioes",
  oportunidades: "oportunidades",
  vendasSdr: "vendas_sdr",
  tempoRespostaMin: "tempo_resposta_min",
  aguardandoHumano: "aguardando_humano",
  leadsWhatsapp: "leads_whatsapp",
};

async function fetchRange(orgId: string, range: Range): Promise<SdrMetricsRow | null> {
  const { data, error } = await supabase.rpc("sdr_metrics", {
    _org_id: orgId,
    _from: range.start ? range.start.toISOString() : undefined,
    _to: range.end ? range.end.toISOString() : undefined,
  });
  if (error) throw error;
  // RETURNS TABLE devolve array; a função sempre produz uma linha só.
  return (data as SdrMetricsRow[] | null)?.[0] ?? null;
}

export const sdrMetricsKeys = {
  all: (orgId: string) => ["sdr-metrics", orgId] as const,
  period: (orgId: string, period: SdrPeriod, comparacao: SdrComparacao = "anterior") =>
    ["sdr-metrics", orgId, period, comparacao] as const,
};

export function useSdrMetrics(period: SdrPeriod, comparacao: SdrComparacao = "anterior") {
  const { orgId } = useOrg();

  return useQuery<SdrMetrics>({
    queryKey: sdrMetricsKeys.period(orgId ?? "", period, comparacao),
    enabled: !!orgId,
    /**
     * SEMPRE revalida ao abrir o painel.
     *
     * O `staleTime` global é de 5 minutos, então importar 93 contatos e navegar
     * para o painel mostrava o número de ANTES -- e o sintoma engana: parece que
     * a importação não funcionou. A pessoa reimporta, e aí produz duplicata ou
     * "já estavam cadastrados", dois caminhos ruins a partir de um número velho.
     *
     * O custo é uma ida ao banco por visita ao painel. Aceito: número de painel
     * desatualizado é pior que uma consulta a mais, porque decisão se toma
     * olhando ele.
     */
    refetchOnMount: "always",
    queryFn: async () => {
      const { current } = getSdrRanges(period);
      const previous = rangeAteAgora(period, comparacao);

      const [atual, anterior] = await Promise.all([
        fetchRange(orgId!, current),
        previous ? fetchRange(orgId!, previous) : Promise.resolve(null),
      ]);

      const metrics = {} as Record<MetricKey, MetricValue>;

      for (const key of Object.keys(COLUNA) as MetricKey[]) {
        const coluna = COLUNA[key]!;
        metrics[key] = {
          value: atual ? (atual[coluna] ?? null) : null,
          previous:
            anterior && !SEM_COMPARACAO.includes(key) ? (anterior[coluna] ?? null) : null,
        };
      }

      return { metrics, pessoasAbordadas: atual?.pessoas_abordadas ?? null };
    },
  });
}
