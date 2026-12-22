/**
 * Os rótulos de período do painel: "1–21 out", "vs. setembro", "Outubro".
 *
 * Tudo derivado de `getSdrRanges`, o MESMO intervalo que as consultas usam. Um
 * rótulo calculado por conta própria poderia dizer "1–21 out" enquanto a
 * consulta pegava outra janela -- e o número embaixo dele estaria certo para um
 * período que a tela não nomeia.
 *
 * Sem dependência de React nem de Supabase de propósito: dá para testar com
 * `agora` fixo.
 */
import { getSdrRanges, rangeAteAgora, type SdrComparacao, type SdrPeriod } from "@/hooks/useSdrMetrics";
import { diaCurto, intervaloCurto } from "@/lib/formato";

export { diaCurto };

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const DIA = 86_400_000;

/** "2026-10-07" como data LOCAL. `new Date("2026-10-07")` é meia-noite UTC, que
 *  no Brasil cai no dia 6 às 21h -- o gráfico rotularia todo ponto um dia antes. */
export function dataDoDia(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d);
}

/** "qua, 7 out" */
export function diaComSemana(d: Date): string {
  return `${SEMANA[d.getDay()]}, ${diaCurto(d)}`;
}

const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export type RotulosDoPeriodo = {
  /** "1–21 out", "1 jul – 21 set". null em "Todo o período". */
  intervalo: string | null;
  /** "1 a 21 de outubro", para o título do gráfico. */
  intervaloPorExtenso: string | null;
  /** O nome do período comparado: "setembro", "ontem". null sem comparação. */
  nomeDaComparacao: string | null;
  /** O trecho que entra na conta: "1–21 set", "ontem até agora". null sem comparação. */
  comparacao: string | null;
  /** Legenda das duas linhas: "Outubro" / "Setembro". */
  legendaAtual: string;
  legendaAnterior: string | null;
  /** Dias do período inteiro; null em "Todo o período". */
  diasNoPeriodo: number | null;
  /** Dias já decorridos, contando hoje. Igual a `diasNoPeriodo` se acabou. */
  diasDecorridos: number | null;
  /** O período ainda está correndo -- só aí "projeção" faz sentido. */
  emAndamento: boolean;
  /** "mês", "semana"… para "Projeção do mês". */
  nomeDoPeriodo: string;
};

/** "o mesmo período de 2025", na forma que cabe depois de "vs.". */
function rotuloDoAnoAnterior(period: SdrPeriod, inicio: Date): string {
  const ano = inicio.getFullYear() - 1;
  if (period === "this_month" || period === "last_month") return `${MESES[inicio.getMonth()]} de ${ano}`;
  const mesmo = { today: "mesmo dia", this_week: "mesma semana", this_quarter: "mesmo trimestre" }[period as "today" | "this_week" | "this_quarter"];
  return mesmo ? `${mesmo} de ${ano}` : String(ano);
}

/**
 * Comparações que fazem sentido para o período. "Este ano" contra o ano
 * anterior JÁ é o período anterior; "todo o período" não tem com o que comparar.
 */
export function comparacoesDoPeriodo(period: SdrPeriod): SdrComparacao[] {
  if (period === "all") return ["nenhuma"];
  if (period === "this_year") return ["anterior", "nenhuma"];
  return ["anterior", "ano_anterior", "nenhuma"];
}

export function rotulosDoPeriodo(
  period: SdrPeriod,
  agora: Date = new Date(),
  comparacaoEscolhida: SdrComparacao = "anterior",
): RotulosDoPeriodo {
  const { current, previous } = getSdrRanges(period, agora);
  const nomeDoPeriodo = {
    today: "dia", this_week: "semana", this_month: "mês", last_month: "mês",
    this_quarter: "trimestre", this_year: "ano", all: "período",
  }[period];

  if (!current.start || !current.end) {
    return {
      intervalo: null, intervaloPorExtenso: "últimos 30 dias", nomeDaComparacao: null, comparacao: null,
      legendaAtual: "Últimos 30 dias", legendaAnterior: null,
      diasNoPeriodo: null, diasDecorridos: null, emAndamento: false, nomeDoPeriodo,
    };
  }

  const inicio = current.start;
  const ultimoDia = new Date(current.end.getFullYear(), current.end.getMonth(), current.end.getDate() - 1);
  const emAndamento = agora < current.end;
  const fimVisivel = emAndamento && agora < ultimoDia ? agora : ultimoDia;
  const diasNoPeriodo = Math.round((current.end.getTime() - inicio.getTime()) / DIA);
  const diasDecorridos = Math.min(
    diasNoPeriodo,
    Math.max(1, Math.round((new Date(fimVisivel.getFullYear(), fimVisivel.getMonth(), fimVisivel.getDate()).getTime() - inicio.getTime()) / DIA) + 1),
  );

  const mesmoMes = inicio.getMonth() === fimVisivel.getMonth() && inicio.getFullYear() === fimVisivel.getFullYear();
  const intervalo = intervaloCurto(inicio, fimVisivel);
  const intervaloPorExtenso = mesmoMes
    ? inicio.getDate() === fimVisivel.getDate()
      ? `${inicio.getDate()} de ${MESES[inicio.getMonth()]}`
      : `${inicio.getDate()} a ${fimVisivel.getDate()} de ${MESES[inicio.getMonth()]}`
    : `${diaCurto(inicio)} a ${diaCurto(fimVisivel)}`;

  const mensal = period === "this_month" || period === "last_month";
  const nomeDaComparacao = !previous || comparacaoEscolhida === "nenhuma"
    ? null
    : comparacaoEscolhida === "ano_anterior" && period !== "this_year"
      ? rotuloDoAnoAnterior(period, inicio)
      : mensal
      ? MESES[previous.start!.getMonth()]
      : { today: "ontem", this_week: "semana anterior", this_quarter: "trimestre anterior", this_year: String(previous.start!.getFullYear()) }[period as "today" | "this_week" | "this_quarter" | "this_year"];

  // Período correndo compara com o MESMO trecho do anterior, e o rótulo diz qual:
  // "vs. 1–21 set" não deixa ninguém supor setembro inteiro.
  const trecho = emAndamento && nomeDaComparacao ? rangeAteAgora(period, comparacaoEscolhida, agora) : null;
  const comparacao = !trecho?.start || !trecho.end
    ? nomeDaComparacao
    : period === "today"
      ? `${nomeDaComparacao} até agora`
      : intervaloCurto(trecho.start, new Date(trecho.end.getTime() - 1), trecho.start.getFullYear() !== inicio.getFullYear());

  return {
    intervalo,
    intervaloPorExtenso,
    nomeDaComparacao,
    comparacao,
    legendaAtual: mensal ? capitalizar(MESES[inicio.getMonth()]) : period === "this_year" ? String(inicio.getFullYear()) : "Este período",
    legendaAnterior: nomeDaComparacao ? capitalizar(nomeDaComparacao) : null,
    diasNoPeriodo,
    diasDecorridos,
    emAndamento,
    nomeDoPeriodo,
  };
}

/**
 * A média que a tela MOSTRA (arredondada) vezes os dias, em dezenas. "Média 13"
 * e "projeção 406" lado a lado fazem a pessoa refazer a conta e achar 403; o
 * "≈" já avisa que é estimativa, então a dezena é a precisão honesta.
 */
export function projetar(media: number, dias: number): number {
  const bruto = Math.round(media) * dias;
  return bruto >= 100 ? Math.round(bruto / 10) * 10 : bruto;
}
