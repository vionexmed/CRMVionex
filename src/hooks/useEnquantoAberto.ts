import { useRef } from "react";

/**
 * O conteúdo de um diálogo ou gaveta, preservado enquanto ele some da tela.
 *
 * Quem chama limpa o registro ao fechar, e a saída ainda está sendo animada: sem isto o título
 * virava "Excluir undefined empresas?" ou "Novo orçamento" por um instante.
 */
export function useEnquantoAberto<T>(aberto: boolean, valor: T): T {
  const ultimo = useRef(valor);
  if (aberto) ultimo.current = valor;
  return ultimo.current;
}
