/**
 * Os números de venda do Início, calculados de uma lista só. Função pura: trocar o período
 * ou de quem é a venda não vai ao banco, e o teste fixa o relógio.
 *
 * Ganho conta pelo dia do FECHAMENTO (`close_date`), como no Pipeline e nos Relatórios.
 */
import { chaveDoDia, intervaloCurto } from "@/lib/formato";

export const PERIODOS = ["mes", "trimestre", "ano"] as const;
export type Periodo = (typeof PERIODOS)[number];
export const ROTULO_DO_PERIODO: Record<Periodo, string> = { mes: "Este mês", trimestre: "Este trimestre", ano: "Este ano" };
const MESES: Record<Periodo, number> = { mes: 1, trimestre: 3, ano: 12 };

export type Fechado = { value: number | null; status: "open" | "won" | "lost" | null; close_date: string | null; owner_id: string | null };
type Aberto = { value: number | null; stage_id: string | null; close_date: string | null; owner_id: string | null };

/** O período corrente até hoje, e o mesmo pedaço do anterior: 22 dias contra 22 dias. */
export function limites(periodo: Periodo, agora: Date) {
  const a = agora.getFullYear();
  const n = MESES[periodo];
  const m = Math.floor(agora.getMonth() / n) * n;
  const de = new Date(a, m, 1);
  const deAntes = new Date(a, m - n, 1);
  // Contado em dias desde o começo, sem passar do fim do período anterior (31 de março contra fevereiro).
  const corridos = Math.round((new Date(a, agora.getMonth(), agora.getDate()).getTime() - de.getTime()) / 86_400_000);
  const ultimoDeAntes = new Date(a, m, 0);
  const ate = new Date(deAntes.getFullYear(), deAntes.getMonth(), deAntes.getDate() + corridos);
  const ateAntes = ate > ultimoDeAntes ? ultimoDeAntes : ate;
  return {
    de: chaveDoDia(de), hoje: chaveDoDia(agora), fim: chaveDoDia(new Date(a, m + n, 0)),
    deAntes: chaveDoDia(deAntes), ateAntes: chaveDoDia(ateAntes),
    rotuloAntes: intervaloCurto(deAntes, ateAntes, deAntes.getFullYear() !== a),
  };
}

const valor = (d: { value: number | null }) => Number(d.value) || 0;
const somar = (l: { value: number | null }[]) => l.reduce((s, d) => s + valor(d), 0);
/** Quanto mudou, em %. Sem base não há comparação: de zero para qualquer coisa não é "+100%". */
const mudou = (agora: number, antes: number) => (antes > 0 ? Math.round(((agora - antes) / antes) * 100) : null);

export function resumirVendas<A extends Aberto>({ abertos, fechados, periodo, agora, chance }: {
  abertos: A[]; fechados: Fechado[]; periodo: Periodo; agora: Date; chance: (d: A) => number;
}) {
  const l = limites(periodo, agora);
  const entre = (d: { close_date: string | null }, de: string, ate: string) => !!d.close_date && d.close_date.slice(0, 10) >= de && d.close_date.slice(0, 10) <= ate;
  const parte = (de: string, ate: string) => {
    const doPeriodo = fechados.filter((d) => entre(d, de, ate));
    const ganhos = doPeriodo.filter((d) => d.status === "won");
    const total = somar(ganhos);
    return {
      total, quantidade: ganhos.length, encerrados: doPeriodo.length,
      taxa: doPeriodo.length ? (ganhos.length / doPeriodo.length) * 100 : null,
      ticket: ganhos.length ? total / ganhos.length : null,
    };
  };
  // Fechado com data adiante de hoje é digitação, mas o dinheiro conta: vai até o fim do período.
  const atual = parte(l.de, l.fim);
  const antes = parte(l.deAntes, l.ateAntes);
  // Data prevista já vencida conta no período corrente, como na visão Previsão do Pipeline.
  const ponderado = abertos.filter((d) => d.close_date && d.close_date.slice(0, 10) <= l.fim).reduce((s, d) => s + (valor(d) * chance(d)) / 100, 0);
  return {
    limites: l, atual, antes,
    variacao: {
      vendido: mudou(atual.total, antes.total),
      ticket: atual.ticket !== null && antes.ticket !== null ? mudou(atual.ticket, antes.ticket) : null,
      /** Em pontos percentuais: "de 20% para 30%" é +10 p.p., e não +50%. */
      taxa: atual.taxa !== null && antes.taxa !== null ? Math.round(atual.taxa - antes.taxa) : null,
    },
    aberto: { total: somar(abertos), quantidade: abertos.length },
    previsao: atual.total + ponderado,
    meses: MESES[periodo],
  };
}

export type MesDeReceita = { chave: string; mes: string; nome: string; total: number; quantidade: number };

const mesCurto = new Intl.DateTimeFormat("pt-BR", { month: "short" });
const mesInteiro = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });

/** Os últimos doze meses, com o corrente por último. Mês sem venda entra com zero. */
export function receitaPorMes(fechados: Fechado[], agora: Date): MesDeReceita[] {
  const meses = Array.from({ length: 12 }, (_, i): MesDeReceita => {
    const d = new Date(agora.getFullYear(), agora.getMonth() - 11 + i, 1);
    return { chave: chaveDoDia(d).slice(0, 7), mes: mesCurto.format(d).replace(".", ""), nome: mesInteiro.format(d), total: 0, quantidade: 0 };
  });
  const porChave = new Map(meses.map((m) => [m.chave, m]));
  for (const d of fechados) {
    const m = d.status === "won" && d.close_date ? porChave.get(d.close_date.slice(0, 7)) : undefined;
    if (m) { m.total += valor(d); m.quantidade += 1; }
  }
  return meses;
}

/** Quanto há em cada etapa do funil, na ordem dele. Etapa vazia aparece: o buraco é a notícia. */
export function porEtapa<E extends { id: string; name: string }>(etapas: E[], abertos: Aberto[]) {
  return etapas.map((e) => {
    const nela = abertos.filter((d) => d.stage_id === e.id);
    return { id: e.id, nome: e.name, total: somar(nela), quantidade: nela.length };
  });
}

/** Quem mais vendeu no período. Quem não vendeu fica fora: é ranking, e não cobrança. */
export function rankingDeVendas(fechados: Fechado[], pessoas: { id: string; nome: string }[], l: { de: string; fim: string }) {
  return pessoas.map((p) => {
    const dela = fechados.filter((d) => d.status === "won" && d.owner_id === p.id && !!d.close_date && d.close_date.slice(0, 10) >= l.de && d.close_date.slice(0, 10) <= l.fim);
    return { ...p, total: somar(dela), quantidade: dela.length };
  }).filter((p) => p.quantidade > 0).sort((a, b) => b.total - a.total || b.quantidade - a.quantidade);
}
