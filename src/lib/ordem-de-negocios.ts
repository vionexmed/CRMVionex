/** A ordem dos negócios, igual no quadro (no navegador) e na lista paginada (no servidor). */
export type OrdemDoFunil = "recentes" | "valor" | "fechamento" | "atualizacao" | "titulo" | "situacao";
export type Sentido = "asc" | "desc";

/** O sentido que cada ordem usa ao ser escolhida: o maior valor primeiro, o prazo mais próximo primeiro. */
export const SENTIDO_PADRAO: Record<OrdemDoFunil, Sentido> = {
  recentes: "desc", valor: "desc", atualizacao: "desc", fechamento: "asc", titulo: "asc", situacao: "asc",
};

export const COLUNA_DA_ORDEM: Record<OrdemDoFunil, string> = {
  recentes: "created_at", valor: "value", fechamento: "close_date", atualizacao: "updated_at", titulo: "title", situacao: "status",
};
