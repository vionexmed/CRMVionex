/**
 * A aritmética do orçamento, sem banco e sem importar nada.
 *
 * É UM lugar de propósito: a soma aparece no construtor, na lista, no painel, na página do cliente
 * e no comprovante do aceite. Duas contas divergindo por arredondamento é a diferença entre o total
 * que o cliente viu e o que o CRM registrou.
 */

/** 'alternativa' é "escolha uma": as alternativas de um orçamento formam um grupo só. */
export type TipoDeItem = "incluido" | "opcional" | "alternativa";

export type ItemCalculavel = {
  preco_unit: number;
  quantidade: number;
  desconto: number;
  /** Ausente (item antigo, modelo antigo) conta como escolhido. */
  escolhido?: boolean | null;
};

const centavos = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

/** Piso em zero: desconto maior que a linha não vira crédito. */
export function totalDoItem(i: ItemCalculavel): number {
  return centavos(Math.max(0, Number(i.preco_unit) * Number(i.quantidade) - Number(i.desconto)));
}

/** Só soma o que está escolhido. O desconto geral para no subtotal: total negativo não existe. */
export function totaisDoOrcamento(itens: ItemCalculavel[], descontoGeral = 0): { subtotal: number; desconto: number; total: number } {
  const subtotal = centavos(itens.reduce((s, i) => (i.escolhido === false ? s : s + totalDoItem(i)), 0));
  const desconto = Math.min(Number(descontoGeral) || 0, subtotal);
  return { subtotal, desconto, total: centavos(subtotal - desconto) };
}

type Escolhivel = { id: string; tipo?: string | null; escolhido?: boolean | null };

/**
 * O que vale da escolha do cliente: os incluídos sempre, os opcionais que ele marcou e uma
 * alternativa. `null` quando há alternativas e nenhuma (ou mais de uma) foi escolhida.
 */
export function aplicarEscolha<T extends Escolhivel>(itens: T[], ids: readonly string[] | null | undefined): (T & { escolhido: boolean })[] | null {
  const marcados = ids ? new Set(ids) : null;
  const novos = itens.map((i) => ({
    ...i, escolhido: i.tipo === "opcional" || i.tipo === "alternativa" ? (marcados ? marcados.has(i.id) : i.escolhido !== false) : true,
  }));
  const alternativas = novos.filter((i) => i.tipo === "alternativa");
  return alternativas.length > 0 && alternativas.filter((i) => i.escolhido).length !== 1 ? null : novos;
}

/** O dia de hoje no Brasil, "AAAA-MM-DD". O servidor roda em UTC e virava o dia às 21h. */
export const hojeNoBrasil = (agora: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);

/** Válido "até 16/09" vale o dia 16 todo. */
export const venceu = (validoAte: string | null | undefined, agora?: Date): boolean => !!validoAte && validoAte.slice(0, 10) < hojeNoBrasil(agora);
