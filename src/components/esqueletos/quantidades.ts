/**
 * De cada consulta, só QUANTOS itens vieram da última vez (e se veio vazia). É o que o ensaio usa
 * depois de uma versão nova ou de mudar o tamanho da janela, quando a foto antiga já não serve:
 * quem tem três contatos espera por três linhas, e não por uma tela cheia. Nenhum conteúdo.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { QUANTIDADES } from "@/lib/foto-da-tela";

type Quantos = number | null | Record<string, number | null>;
/** O termo da busca faz parte da chave destas. */
const COM_BUSCA = ["emails-no-texto", "global-search"];

/** Sem o id da empresa nem o de ninguém: o endereço é o assunto. */
const nomeDa = (chave: QueryKey) => chave.map((p) => (typeof p !== "string" ? typeof p : p.length > 24 ? "#" : p)).join("|");

function medir(dados: unknown): Quantos | undefined {
  if (dados === null) return null;
  if (Array.isArray(dados)) return dados.length;
  if (typeof dados !== "object" || dados instanceof Map) return undefined;
  const partes = Object.entries(dados as object).flatMap(([k, v]): [string, number | null][] => (v === null ? [[k, null]] : Array.isArray(v) ? [[k, v.length]] : []));
  return Object.fromEntries(partes);
}

const ler = (): Record<string, Quantos> => {
  try { return JSON.parse(localStorage.getItem(QUANTIDADES) ?? "{}") as Record<string, Quantos>; } catch { return {}; }
};

export function anotarQuantidades(consultas: QueryClient) {
  const guardadas = ler();
  for (const q of consultas.getQueryCache().getAll()) {
    if (q.state.status !== "success" || !q.getObserversCount() || COM_BUSCA.includes(String(q.queryKey[0]))) continue;
    const quantos = medir(q.state.data);
    if (quantos !== undefined) guardadas[nomeDa(q.queryKey)] = quantos;
  }
  try { localStorage.setItem(QUANTIDADES, JSON.stringify(guardadas)); } catch { /* sem armazenamento: vale a quantidade típica */ }
}

const cortar = (v: unknown, n: number | null) => (n === null ? null : Array.isArray(v) ? v.slice(0, n) : v);

/** A amostra com a quantidade que esta empresa costuma ter. `undefined` guardado é consulta nunca vista. */
export function naQuantidade(chave: QueryKey, amostra: unknown, guardadas: Record<string, Quantos>): unknown {
  const quantos = guardadas[nomeDa(chave)];
  if (quantos === undefined || amostra === undefined) return amostra;
  if (quantos === null || typeof quantos !== "object") return cortar(amostra, quantos as number | null);
  if (!amostra || typeof amostra !== "object" || Array.isArray(amostra)) return amostra;
  return Object.fromEntries(Object.entries(amostra).map(([k, v]) => [k, k in quantos ? cortar(v, quantos[k]) : v]));
}

export { ler as quantidadesGuardadas, nomeDa };
