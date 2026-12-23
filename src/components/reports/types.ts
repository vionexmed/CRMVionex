import { formatarMoedaInteira } from "@/lib/formato";
import { exportarCSV } from "@/lib/csv";

export {
  PERIODOS, eixoDosDados, getPeriodRange, inPeriod, rotuloDoIntervalo, type PeriodFilter, type PeriodRange,
} from "@/lib/periodo-do-relatorio";

// ── Types ─────────────────────────────────────
export type Stage = { id: string; name: string; order: number; color: string | null; win_probability: number | null; pipeline_id: string };
export type Deal = {
  id: string; title: string; value: number | null; stage_id: string | null;
  status: string | null; loss_reason: string | null; loss_reason_id?: string | null; owner_id: string | null;
  created_at: string | null; updated_at: string | null; close_date: string | null;
  probability: number | null; company_id: string | null; contact_id: string | null;
  currency: string | null; etapa_desde?: string | null;
};
export type Profile = { id: string; name: string | null; email: string | null };
export type Pipeline = { id: string; name: string; is_default: boolean | null };
export type ActivityRow = {
  id: string; type: string; title: string; due_date: string | null;
  completed_at: string | null; created_at: string | null; user_id: string | null;
};
/**
 * `lifecycle_stage`, não `status`.
 *
 * A coluna `status` é LEGADO, tem 4 valores contra os 6 de `lifecycle_stage`, e
 * o gatilho que sincroniza as duas mapeia com PERDA: `contacted` colapsa em
 * `lead`, `opportunity` colapsa em `prospect`. Relatório lendo `status` conta
 * quatro grupos onde a tela de Contatos mostra seis.
 *
 * Fora do tipo de propósito: enquanto `status` estiver aqui, alguém volta a ler.
 */
export type Contact = { id: string; first_name: string; last_name: string | null; lifecycle_stage: string | null; lead_score: number | null; created_at: string | null; owner_id: string | null; };
export type Company = { id: string; name: string };

/**
 * A data que põe o negócio num período: fechado conta no dia em que FECHOU;
 * aberto, no dia em que entrou. É o critério do painel -- por criação, um mês já
 * fechado mudaria de resultado quando um negócio antigo fosse ganho.
 */
export function dataDoNegocio(d: Pick<Deal, "status" | "close_date" | "updated_at" | "created_at">): string | null {
  return d.status === "won" || d.status === "lost" ? d.close_date ?? d.updated_at : d.created_at;
}

// ── Contas e números ──────────────────────────

/** Mantido como `fmt` porque os relatórios importam este nome. */
export const fmt = (v: number) => formatarMoedaInteira(v);

export const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

/** "44%", ou "Sem dados" quando não há sobre o que calcular: 0% afirmaria que nada deu certo. */
export const taxa = (n: number, d: number) => (d > 0 ? `${pct(n, d)}%` : "Sem dados");

/**
 * A paleta de série, SÓ em token e sempre nesta ordem.
 *
 * A ordem é o que separa as vizinhas, inclusive para daltônicos (conferida nos dois
 * temas). Cores de ESTADO não entram: verde, laranja de aviso e vermelho dizem "deu
 * certo", "atenção" e "falhou", e "Nota" ou "Tarefa" não são nada disso.
 */
export const CHART_COLORS = [
  "hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))",
  "hsl(var(--chart-4))", "hsl(var(--chart-5))", "hsl(var(--chart-6))",
  "hsl(var(--chart-7))", "hsl(var(--chart-8))",
];

export const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** Mantido como `downloadCSV` porque os relatórios importam este nome. */
export function downloadCSV(rows: Record<string, unknown>[], filename: string) {
  exportarCSV(rows, filename);
}
