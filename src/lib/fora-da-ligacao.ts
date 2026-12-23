/**
 * O painel do agente fica ao lado da ficha: perguntar sobre ela não pode fechá-la.
 *
 * A barra da ligação fica por cima das gavetas e dos diálogos. Tocar nela (desligar, deixar
 * mudo) não é "clicar fora": fechar a ficha no meio da conversa perderia o que se lia.
 */
export const foraDaLigacao = <E extends Event>(fechar?: (e: E) => void) => (e: E) => {
  if ((e.target as Element | null)?.closest?.(".vx-ligacao, .vx-agente")) e.preventDefault();
  else fechar?.(e);
};
