import { estaAberto, temPalavras, type Config, type Gatilho } from "@/lib/atendente";

export type Momento = "agora" | "aberto" | "fechado";

/** Agora, ou o próximo instante em que a empresa está aberta (ou fechada). Sem nenhum na semana, agora mesmo. */
export function momento(c: Config, quando: Momento, agora = new Date()): Date {
  if (quando === "agora") return agora;
  for (let i = 0; i < 7 * 48; i++) {
    const t = new Date(agora.getTime() + i * 30 * 60_000);
    if (estaAberto(c, t) === (quando === "aberto")) return t;
  }
  return agora;
}

/** O que oferecer para começar o teste. Com palavra escolhida, a primeira é uma que funciona e a última, uma que não. */
export function exemplosDe(g?: Gatilho): string[] {
  if (g?.tipo === "story_mencao") return ["Marcar o perfil"];
  const palavras = g && temPalavras(g.tipo) ? g.palavras.split(",").map((p) => p.trim()).filter(Boolean) : [];
  if (palavras.length) return [...palavras.slice(0, 2), "Que lindo!"];
  if (!g || g.tipo === "direct") return ["Oi, bom dia", "Quanto custa?", "Quero falar com uma pessoa"];
  return g.tipo === "story_resposta" ? ["Amei! 😍", "Quanto custa?"] : ["Eu quero!", "Que lindo!"];
}
