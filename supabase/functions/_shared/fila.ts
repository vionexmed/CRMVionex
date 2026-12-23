/** O que roda sozinho passa por muitas empresas: vários de cada vez, com hora para parar. */

/** Até `quantos` ao mesmo tempo. Um que falha não derruba os outros. */
export async function emParalelo<T>(itens: T[], quantos: number, fazer: (item: T) => Promise<unknown>): Promise<void> {
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(quantos, itens.length) }, async () => {
    while (proximo < itens.length) {
      const item = itens[proximo++];
      try { await fazer(item); } catch (e) { console.error("fila", e instanceof Error ? e.message : e); }
    }
  }));
}

/** Pega e faz, até acabar a fila, o tempo ou o máximo. O que sobrar é da próxima rodada. */
export async function enquantoHouver<T>(
  { pegar, fazer, quantos, segundos, maximo }: { pegar: () => Promise<T[]>; fazer: (item: T) => Promise<unknown>; quantos: number; segundos: number; maximo: number },
): Promise<number> {
  const fim = Date.now() + segundos * 1000;
  let feitos = 0;
  while (feitos < maximo && Date.now() < fim) {
    const itens = await pegar();
    if (!itens.length) break;
    await emParalelo(itens, quantos, fazer);
    feitos += itens.length;
  }
  return feitos;
}

/**
 * Responde já e continua trabalhando. Quem chama é o relógio do banco, que desliga em poucos segundos:
 * sem isto, a rodada longa podia ser cortada no meio.
 */
export async function emSegundoPlano(trabalho: Promise<unknown>): Promise<void> {
  const seguro = trabalho.catch((e) => console.error("segundo plano", e instanceof Error ? e.message : e));
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(seguro); else await seguro;
}
