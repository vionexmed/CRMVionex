/**
 * O que dá início a um fluxo do Instagram. No WhatsApp há um fluxo só, e qualquer mensagem o começa;
 * aqui cada fluxo tem o seu gatilho. Sem Deno e sem banco: a tela testa com isto.
 */
import { contemPalavra, encaixar, lista, normalizar, um } from "./base.ts";

export const GATILHOS = ["comentario", "direct", "story_resposta", "story_mencao", "live"] as const;
export type TipoDeGatilho = (typeof GATILHOS)[number];
export type Publicacao = { id: string; legenda: string };
export type Gatilho = {
  tipo: TipoDeGatilho;
  /** Separadas por vírgula. Vazio: qualquer texto. */
  palavras: string;
  /** Comentário: só nestas. Vazio: em todas, inclusive nas que ainda vão sair. */
  publicacoes: Publicacao[];
  /** Comentário: o que responder em público. Sai uma, sorteada: texto repetido o Instagram trata como spam. */
  respostas: string[];
};
export type Evento = { tipo: TipoDeGatilho; texto: string; publicacao?: string | null };

export const LIMITES_DO_GATILHO = { publicacoes: 20, respostas: 5 } as const;
export const novoGatilho = (tipo: TipoDeGatilho, m: Partial<Gatilho> = {}): Gatilho => ({ tipo, palavras: "", publicacoes: [], respostas: [], ...m });
export function lerGatilho(gravado: unknown): Gatilho {
  const g = encaixar(novoGatilho("direct"), gravado);
  return {
    tipo: um(g.tipo, ["direct", ...GATILHOS]), palavras: g.palavras.slice(0, 500),
    publicacoes: lista({ id: "", legenda: "" }, g.publicacoes, LIMITES_DO_GATILHO.publicacoes).filter((p) => p.id),
    respostas: g.respostas.filter((r): r is string => typeof r === "string").slice(0, LIMITES_DO_GATILHO.respostas),
  };
}

/** Quem marca a empresa no story não escreve nada: não há palavra a procurar. */
export const temPalavras = (t: TipoDeGatilho) => t !== "story_mencao";
/** O gatilho vem de fora do direct: a pessoa ainda não escreveu para a empresa. */
export const vemDeComentario = (g: Pick<Gatilho, "tipo"> | undefined) => g?.tipo === "comentario" || g?.tipo === "live";
/** Pediu isto agora: vale mesmo que outro fluxo tenha acabado há pouco. Só "qualquer mensagem" espera. */
export const pediuDeProposito = (g: Gatilho) => g.tipo !== "direct" || g.palavras.trim() !== "";

export function dispara(g: Gatilho, e: Evento): boolean {
  if (g.tipo !== e.tipo) return false;
  if (temPalavras(g.tipo) && g.palavras.trim() && !contemPalavra(e.texto, g.palavras)) return false;
  return g.tipo !== "comentario" || !g.publicacoes.length || g.publicacoes.some((p) => p.id === e.publicacao);
}

const peso = (g: Gatilho) => (temPalavras(g.tipo) && g.palavras.trim() ? 2 : 0) + (g.tipo === "comentario" && g.publicacoes.length ? 1 : 0);
/** Entre os que servem, o mais específico: com palavra, depois com publicação escolhida. Empate: o mais antigo. */
export function escolherFluxo<F extends { gatilho: Gatilho }>(fluxos: F[], e: Evento): F | null {
  const servem = fluxos.filter((f) => dispara(f.gatilho, e));
  // Respondeu a um story e nenhum fluxo é de story: continua sendo uma mensagem no direct.
  if (!servem.length && e.tipo === "story_resposta") return escolherFluxo(fluxos, { ...e, tipo: "direct" });
  return servem.reduce<F | null>((melhor, f) => (!melhor || peso(f.gatilho) > peso(melhor.gatilho) ? f : melhor), null);
}

const palavrasDe = (g: Gatilho) => (temPalavras(g.tipo) ? g.palavras.split(",").map((p) => normalizar(p).trim()).filter(Boolean) : []);
/** O fluxo ligado que sempre responde no lugar deste, e por isso este nunca começa. `fluxos`: do mais antigo ao mais novo. */
export function encobertoPor<F extends { gatilho: Gatilho }>(fluxos: F[], f: F): F | null {
  const contem = (a: string[], b: string[]) => b.every((x) => a.includes(x));
  return fluxos.slice(0, Math.max(0, fluxos.indexOf(f))).find((g) => g.gatilho.tipo === f.gatilho.tipo && peso(g.gatilho) === peso(f.gatilho)
    && contem(palavrasDe(g.gatilho), palavrasDe(f.gatilho)) && contem(g.gatilho.publicacoes.map((p) => p.id), f.gatilho.tipo === "comentario" ? f.gatilho.publicacoes.map((p) => p.id) : [])) ?? null;
}
