import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * O tailwind-merge só conhece os nomes de fábrica. Sem estes, `h-10` por cima de
 * `h-control` deixava as DUAS classes no elemento, e quem ganhava era a ordem da
 * folha de estilo: a altura pedida na tela era ignorada em silêncio.
 * Token novo em tailwind.config.ts nessas famílias entra aqui também.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      h: [{ h: ["control", "row"] }],
      "min-h": [{ "min-h": ["control", "row"] }],
      rounded: [{ rounded: ["menu"] }],
      shadow: [{ shadow: ["card", "card-hover", "pop", "janela"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Indexa uma lista por id, para consulta em tempo constante.
 *
 * O projeto tinha 22 lugares com `.find()` DENTRO de `.map()` -- para cada
 * negócio, varrer a lista de etapas; para cada contato, varrer a de empresas.
 * Isso é O(n×m), e roda a cada render, não só quando os dados mudam.
 *
 * Onde os dois lados crescem -- contatos × empresas, inscrições × contatos,
 * histórico × contatos -- é O(n²) de verdade: mil contatos e mil empresas dão um
 * milhão de comparações por render.
 *
 * Sempre dentro de `useMemo`: construir o índice a cada render trocaria uma
 * varredura por outra.
 */
export function indexarPorId<T extends { id: string }>(itens: readonly T[] | null | undefined): Map<string, T> {
  const indice = new Map<string, T>();
  for (const item of itens ?? []) indice.set(item.id, item);
  return indice;
}

/** Os ids de cada grupo. Serve ao "Desfazer" em lote: cada um volta ao que era. */
export function agruparPor<T extends { id: string }, C>(itens: T[], chave: (item: T) => C): Map<C, string[]> {
  const grupos = new Map<C, string[]>();
  for (const id of new Set(itens.map((i) => i.id))) {
    const c = chave(itens.find((i) => i.id === id)!);
    grupos.set(c, [...(grupos.get(c) ?? []), id]);
  }
  return grupos;
}
