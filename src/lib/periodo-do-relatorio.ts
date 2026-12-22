/**
 * O período de um relatório: os nomes do seletor, o intervalo que cada um cobre e o eixo de
 * tempo dos gráficos. Sem React nem Supabase, para testar com `now` fixo.
 */
import { diaCurto, intervaloCurto, lerData } from "@/lib/formato";

export type PeriodFilter =
  | "7d" | "30d" | "90d" | "this_month" | "last_month" | "this_quarter" | "this_year" | "all" | "custom";

/** Na ordem do seletor. "custom" fica de fora: quem o liga são as duas datas. */
export const PERIODOS: readonly { valor: PeriodFilter; rotulo: string }[] = [
  { valor: "7d", rotulo: "Últimos 7 dias" },
  { valor: "30d", rotulo: "Últimos 30 dias" },
  { valor: "90d", rotulo: "Últimos 90 dias" },
  { valor: "this_month", rotulo: "Este mês" },
  { valor: "last_month", rotulo: "Mês anterior" },
  { valor: "this_quarter", rotulo: "Este trimestre" },
  { valor: "this_year", rotulo: "Este ano" },
  { valor: "all", rotulo: "Todo o período" },
];

/** Intervalo semiaberto [start, end): o último dia do período entra inteiro. */
export type PeriodRange = { start: Date | null; end: Date | null };

export function getPeriodRange(period: PeriodFilter, now: Date = new Date(), datas?: { de: string; ate: string }): PeriodRange {
  const ano = now.getFullYear();
  const mes = now.getMonth();
  const dia = now.getDate();
  const trimestre = Math.floor(mes / 3) * 3;
  /** Os últimos `n` dias CONTANDO hoje. */
  const ultimos = (n: number) => ({ start: new Date(ano, mes, dia - n + 1), end: new Date(ano, mes, dia + 1) });
  switch (period) {
    case "7d": return ultimos(7);
    case "30d": return ultimos(30);
    case "90d": return ultimos(90);
    case "this_month": return { start: new Date(ano, mes, 1), end: new Date(ano, mes + 1, 1) };
    // `end` era o último dia do mês à MEIA-NOITE, e o que aconteceu durante ele
    // ficava fora do relatório.
    case "last_month": return { start: new Date(ano, mes - 1, 1), end: new Date(ano, mes, 1) };
    case "this_quarter": return { start: new Date(ano, trimestre, 1), end: new Date(ano, trimestre + 3, 1) };
    case "this_year": return { start: new Date(ano, 0, 1), end: new Date(ano + 1, 0, 1) };
    case "custom": {
      if (!datas?.de || !datas.ate) return { start: null, end: null };
      const ate = lerData(datas.ate);
      return { start: lerData(datas.de), end: new Date(ate.getFullYear(), ate.getMonth(), ate.getDate() + 1) };
    }
    default: return { start: null, end: null };
  }
}

/** Os dias que já entraram na conta: "1–22 dez" no mês corrente, "1–30 nov" no fechado. */
export function rotuloDoIntervalo({ start, end }: PeriodRange, now: Date = new Date()): string | null {
  if (!start || !end) return null;
  const ultimo = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  const ate = now > start && now < ultimo ? now : ultimo;
  return intervaloCurto(start, ate, ate.getFullYear() !== now.getFullYear());
}

export function inPeriod(dateStr: string | null, range: PeriodRange): boolean {
  if (!dateStr) return !range.start;
  const d = lerData(dateStr);
  if (range.start && d < range.start) return false;
  if (range.end && d >= range.end) return false;
  return true;
}

const DIA = 86_400_000;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * Os pontos do eixo de tempo de um período: um por dia, ou um por mês quando os dias não
 * caberiam (mais de três meses viram um borrão de 365 pontos).
 *
 * `chave(data)` diz em qual ponto uma data cai; `-1` quando está fora do eixo. Só entram dias
 * que já aconteceram: dia futuro com zero leria como queda.
 */
export function eixoDoTempo(range: { start: Date; end: Date }, now: Date = new Date()): { porMes: boolean; rotulos: string[]; chave: (d: Date) => number } {
  const amanha = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const fim = range.end < amanha ? range.end : amanha;
  const { start } = range;
  // Arredonda: com horário de verão um dia do intervalo tem 23 ou 25 horas.
  const dias = Math.max(1, Math.round((fim.getTime() - start.getTime()) / DIA));
  if (dias <= 92) {
    return {
      porMes: false,
      rotulos: Array.from({ length: dias }, (_, i) => diaCurto(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))),
      chave: (d) => {
        const i = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - start.getTime()) / DIA);
        return i >= 0 && i < dias ? i : -1;
      },
    };
  }
  const ultimo = new Date(fim.getTime() - 1);
  const meses = (ultimo.getFullYear() - start.getFullYear()) * 12 + ultimo.getMonth() - start.getMonth() + 1;
  return {
    porMes: true,
    rotulos: Array.from({ length: meses }, (_, i) => {
      const m = new Date(start.getFullYear(), start.getMonth() + i, 1);
      return meses > 12 ? `${MESES[m.getMonth()]} ${String(m.getFullYear()).slice(2)}` : MESES[m.getMonth()];
    }),
    chave: (d) => {
      const i = (d.getFullYear() - start.getFullYear()) * 12 + d.getMonth() - start.getMonth();
      return i >= 0 && i < meses ? i : -1;
    },
  };
}

/** O eixo de um período que pode não ter ponta: "todo o período" começa no primeiro dado que existe. */
export function eixoDosDados(range: PeriodRange, datas: readonly Date[], now: Date = new Date()) {
  const primeira = range.start ?? new Date(datas.reduce((a, d) => Math.min(a, d.getTime()), now.getTime()));
  return eixoDoTempo({
    start: new Date(primeira.getFullYear(), primeira.getMonth(), primeira.getDate()),
    end: range.end ?? new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  }, now);
}
