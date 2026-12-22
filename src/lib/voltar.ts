/**
 * O `state` que leva a tela de detalhe de volta para cá, com a busca e os filtros que
 * estavam na URL. É lido na hora do clique, e não ao desenhar: um filtro escolhido
 * depois ficaria de fora.
 */
export const voltarParaCa = () => ({ voltar: window.location.pathname + window.location.search });
