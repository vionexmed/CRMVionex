import type { Activity } from "@/lib/api/activities";
import { aconteceuEm } from "@/lib/atividade-tipos";
import { normalizarBusca } from "@/lib/formato";

/** As visões da lista. O valor vai na URL (`?prazo=atrasadas`). */
export type Prazo =
  | "fazer" | "atrasadas" | "hoje" | "semana" | "concluidas"
  | "amanha" | "proxima-semana" | "30-dias" | "todas";

export const ROTULO_DO_PRAZO: Record<Prazo, string> = {
  fazer: "Para fazer",
  atrasadas: "Atrasadas",
  hoje: "Hoje",
  semana: "Esta semana",
  concluidas: "Concluídas",
  amanha: "Amanhã",
  "proxima-semana": "Próxima semana",
  "30-dias": "Próximos 30 dias",
  todas: "Todas",
};

/** As que a pessoa alterna o dia todo ficam à vista; as outras, no menu "Mais". */
export const PRAZOS_A_VISTA: Prazo[] = ["fazer", "atrasadas", "hoje", "semana", "concluidas"];
export const PRAZOS_NO_MENU: Prazo[] = ["amanha", "proxima-semana", "30-dias", "todas"];
export const PRAZOS: Prazo[] = [...PRAZOS_A_VISTA, ...PRAZOS_NO_MENU];

/** Histórico ordena por quando ACONTECEU; o resto, por quando vence. */
export const ehHistorico = (p: Prazo) => p === "concluidas" || p === "todas";

/** O dia de hoje mais `dias`, à meia-noite no fuso de quem usa. */
const dia = (agora: Date, dias: number) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + dias);

/** Início e fim (sem incluir o fim) de cada visão com data marcada. A semana começa na segunda. */
function intervalo(p: Prazo, agora: Date): [Date, Date] | null {
  const daSegunda = (agora.getDay() + 6) % 7;
  switch (p) {
    case "hoje": return [dia(agora, 0), dia(agora, 1)];
    case "amanha": return [dia(agora, 1), dia(agora, 2)];
    case "semana": return [dia(agora, -daSegunda), dia(agora, 7 - daSegunda)];
    case "proxima-semana": return [dia(agora, 7 - daSegunda), dia(agora, 14 - daSegunda)];
    case "30-dias": return [dia(agora, 0), dia(agora, 31)];
    default: return null;
  }
}

type ComPrazo = Pick<Activity, "due_date" | "completed_at">;

export const estaAtrasada = (a: ComPrazo, agora: Date = new Date()): boolean =>
  !a.completed_at && !!a.due_date && Date.parse(a.due_date) < agora.getTime();

export function passaNoPrazo(a: ComPrazo, p: Prazo, agora: Date = new Date()): boolean {
  if (p === "todas") return true;
  if (p === "concluidas") return !!a.completed_at;
  if (a.completed_at) return false;
  if (p === "fazer") return true;
  if (p === "atrasadas") return estaAtrasada(a, agora);
  if (!a.due_date) return false;
  const [de, ate] = intervalo(p, agora)!;
  const vence = Date.parse(a.due_date);
  return vence >= de.getTime() && vence < ate.getTime();
}

/** Quantas atividades cada visão traz. É a mesma regra da lista: aba e tabela não se contradizem. */
export function contarPorPrazo(lista: ComPrazo[], agora: Date = new Date()): Record<Prazo, number> {
  const total = Object.fromEntries(PRAZOS.map((p) => [p, 0])) as Record<Prazo, number>;
  for (const a of lista) for (const p of PRAZOS) if (passaNoPrazo(a, p, agora)) total[p] += 1;
  return total;
}

/** Vencimento mais próximo primeiro e "sem prazo" no fim; no histórico, a mais recente primeiro. */
export function ordenarAtividades<A extends Activity>(lista: A[], p: Prazo): A[] {
  if (ehHistorico(p)) return [...lista].sort((x, y) => aconteceuEm(y) - aconteceuEm(x));
  const vence = (a: A) => (a.due_date ? Date.parse(a.due_date) : Infinity);
  // `Infinity - Infinity` é NaN, e NaN embaralha a lista: duas sem prazo empatam em zero.
  return [...lista].sort((x, y) => (vence(x) === vence(y) ? 0 : vence(x) - vence(y)));
}

/** Todas as palavras digitadas têm que aparecer, em qualquer ordem e sem ligar para acento. */
export function casaComBusca(termo: string, ...campos: (string | null | undefined)[]): boolean {
  const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return true;
  const texto = normalizarBusca(campos.filter(Boolean).join(" "));
  return palavras.every((p) => texto.includes(p));
}

export type Grupo = "atrasadas" | "hoje" | "amanha" | "depois" | "sem-prazo";
export const ROTULO_DO_GRUPO: Record<Grupo, string> = {
  atrasadas: "Atrasadas", hoje: "Hoje", amanha: "Amanhã", depois: "Mais adiante", "sem-prazo": "Sem prazo",
};

/** Em que bloco a atividade cai na visão "Para fazer". */
export function grupoDoPrazo(a: ComPrazo, agora: Date = new Date()): Grupo {
  if (!a.due_date) return "sem-prazo";
  if (estaAtrasada(a, agora)) return "atrasadas";
  if (passaNoPrazo(a, "hoje", agora)) return "hoje";
  return passaNoPrazo(a, "amanha", agora) ? "amanha" : "depois";
}

/** O dia em que a atividade aparece no calendário: o prazo ou, sem ele, quando aconteceu. */
export const momentoNoCalendario = (a: Activity): string | null => a.due_date ?? a.completed_at ?? a.created_at;
