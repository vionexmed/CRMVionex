import { formatarMesAno, lerData } from "@/lib/formato";

/**
 * A previsão de fechamento, calculada em um lugar só. A tela é uma: a visão Previsão do
 * Pipeline (`crm/DealsForecast`).
 *
 * Existiam DUAS, com os MESMOS limiares e nomes DIFERENTES para a mesma coisa:
 *
 *     prob ≥ 80    "Comprometido"   ·   "Pessimista"
 *     prob ≥ 50    "Melhor caso"    ·   "Realista"
 *     prob ≥ 30    (não existia)    ·   "Otimista"
 *
 * O mesmo R$ 50.000 aparecia como "Comprometido" numa tela e "Pessimista" na
 * outra, e nada dizia que era o mesmo número. Pior: "Pessimista" para a faixa
 * MAIS confiável é contraintuitivo — soa como o pior caso, e é a estimativa que
 * tem mais chance de se confirmar.
 *
 * Vocabulário adotado: o padrão de previsão de vendas — Comprometido, Provável,
 * Possível. Cada nome diz a CONFIANÇA, não o humor de quem olha.
 */

/** Uma faixa de confiança: o piso de probabilidade e como ela se chama. */
export type FaixaPrevisao = {
  chave: "comprometido" | "provavel" | "possivel";
  rotulo: string;
  /** Probabilidade mínima do negócio para entrar nesta faixa. */
  minimo: number;
  /** Para barra e ponto de legenda: confiança é uma ordem, então é uma cor só que escurece. */
  corCss: string;
};

export const FAIXAS_PREVISAO: FaixaPrevisao[] = [
  {
    chave: "comprometido",
    rotulo: "Comprometido",
    minimo: 80,
    corCss: "var(--stage-6)",
  },
  {
    chave: "provavel",
    rotulo: "Provável",
    minimo: 50,
    corCss: "var(--stage-4)",
  },
  {
    chave: "possivel",
    rotulo: "Possível",
    minimo: 30,
    corCss: "var(--stage-2)",
  },
];

export type NegocioParaPrevisao = {
  value?: number | string | null;
  probability?: number | string | null;
  close_date?: string | null;
};

/**
 * A chance do negócio: a dele, quando alguém a definiu; senão a da etapa -- a
 * mesma regra da ficha do negócio. Todo negócio nasce com 0, e lendo só o campo
 * dele a previsão ficava zerada com o funil cheio.
 */
export function chanceDoNegocio(
  negocio: { probability?: number | string | null; stage_id?: string | null },
  etapas: ReadonlyMap<string, { win_probability?: number | string | null }>,
): number {
  return Number(negocio.probability) || Number(etapas.get(negocio.stage_id ?? "")?.win_probability) || 0;
}

export type MesDePrevisao<T> = {
  /** "2026-09" — serve de chave e de critério de ordenação. */
  chave: string;
  /** "setembro de 2026" */
  rotulo: string;
  comprometido: number;
  provavel: number;
  possivel: number;
  /** Todos os negócios abertos do mês, independente da probabilidade. */
  pipeline: number;
  negocios: T[];
};

/** "2026-09", a partir de uma data. */
function chaveDoMes(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Agrupa os negócios por mês de fechamento e soma cada faixa.
 *
 * `meses` limita a janela a partir do mês corrente. Sem ele, devolve todos os
 * meses em que há negócio — que é o que a tela mostra.
 *
 * Negócio sem `close_date`, ou com a data já vencida e ainda aberto, conta no mês
 * corrente: descartá-lo esconderia valor da soma, e no passado ele não fecha mais. A
 * tela marca a linha para a pessoa escolher outra data (`previsaoVencida`).
 */
export function calcularPrevisao<T extends NegocioParaPrevisao>(
  negocios: T[],
  opcoes: { meses?: number; hoje?: Date; chance?: (n: T) => number } = {},
): MesDePrevisao<T>[] {
  const hoje = opcoes.hoje ?? new Date();
  const porMes = new Map<string, MesDePrevisao<T>>();

  // Com janela fixa, os meses existem mesmo vazios — senão o gráfico pula de
  // setembro para novembro quando outubro não tem negócio, e a lacuna parece
  // dado em vez de ausência.
  if (opcoes.meses) {
    for (let i = 0; i < opcoes.meses; i++) {
      const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
      const chave = chaveDoMes(d);
      porMes.set(chave, {
        chave, rotulo: formatarMesAno(d),
        comprometido: 0, provavel: 0, possivel: 0, pipeline: 0, negocios: [],
      });
    }
  }

  for (const n of negocios) {
    let data = n.close_date ? lerData(n.close_date) : hoje;
    if (isNaN(data.getTime())) continue;
    if (data < hoje) data = hoje;
    const chave = chaveDoMes(data);

    let mes = porMes.get(chave);
    if (!mes) {
      // Fora da janela pedida, o negócio é descartado — e é intencional: três
      // meses não somam um fechamento previsto para o ano que vem.
      if (opcoes.meses) continue;
      mes = {
        chave, rotulo: formatarMesAno(data),
        comprometido: 0, provavel: 0, possivel: 0, pipeline: 0, negocios: [],
      };
      porMes.set(chave, mes);
    }

    const valor = Number(n.value) || 0;
    const prob = opcoes.chance ? opcoes.chance(n) : Number(n.probability) || 0;
    mes.pipeline += valor;
    if (prob >= 80) mes.comprometido += valor;
    if (prob >= 50) mes.provavel += valor;
    if (prob >= 30) mes.possivel += valor;
    mes.negocios.push(n);
  }

  return [...porMes.values()].sort((a, b) => a.chave.localeCompare(b.chave));
}

/** A data prevista já passou e o negócio continua aberto. O dia de hoje ainda vale. */
export function previsaoVencida(closeDate: string | null | undefined, hoje: Date = new Date()): boolean {
  if (!closeDate) return false;
  const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return lerData(closeDate) < inicioDeHoje;
}

/** Soma de todos os meses, para os cartões do topo. */
export function totaisDaPrevisao<T>(meses: MesDePrevisao<T>[]) {
  return meses.reduce(
    (acc, m) => ({
      comprometido: acc.comprometido + m.comprometido,
      provavel: acc.provavel + m.provavel,
      possivel: acc.possivel + m.possivel,
      pipeline: acc.pipeline + m.pipeline,
    }),
    { comprometido: 0, provavel: 0, possivel: 0, pipeline: 0 },
  );
}
