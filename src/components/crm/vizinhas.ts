/**
 * A janela que se abre para LER começa com o foco nela, e não no primeiro botão: ele nascia
 * com o anel de foco aceso, como se já estivesse escolhido.
 */
export const focarAJanela = (e: Event) => {
  const janela = e.currentTarget as HTMLElement;
  // Um campo com `autoFocus` já pegou o foco: a ficha abriu em edição.
  e.preventDefault();
  if (!janela.contains(document.activeElement)) janela.focus();
};

/** As vizinhas da ficha na lista. Sem `anterior`, é a primeira da página; sem `proxima`, a última. */
export type Vizinhas = { anterior?: () => void; proxima?: () => void };

/** As vizinhas de `id` em `ids`, na ordem em que a lista está na tela. */
export function vizinhasDe(ids: string[], id: string | null | undefined, abrir: (id: string) => void): Vizinhas | undefined {
  const i = id ? ids.indexOf(id) : -1;
  if (i < 0 || ids.length < 2) return undefined;
  return {
    anterior: i > 0 ? () => abrir(ids[i - 1]) : undefined,
    proxima: i < ids.length - 1 ? () => abrir(ids[i + 1]) : undefined,
  };
}
