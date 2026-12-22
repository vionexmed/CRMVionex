/** Da paleta de gráficos: as mesmas cores nos dois temas, e distinguíveis entre si. */
export const CORES_DE_TAG = ["1", "2", "3", "4", "5", "6", "7", "8"];

/** A escolhida, ou uma fixa pelo nome: a mesma tag tem sempre a mesma cor, em qualquer tela. */
export function corDaTag(tag: { name: string; color: string | null }): string {
  const cor = tag.color && CORES_DE_TAG.includes(tag.color)
    ? tag.color
    : CORES_DE_TAG[[...tag.name].reduce((soma, letra) => soma + letra.charCodeAt(0), 0) % CORES_DE_TAG.length];
  return `hsl(var(--chart-${cor}))`;
}
