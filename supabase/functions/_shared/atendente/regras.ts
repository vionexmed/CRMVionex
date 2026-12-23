/**
 * O atendente do WhatsApp: as regras que valem para a empresa inteira (horário, IA, equipe).
 * O caminho da conversa está em `fluxo.ts`.
 *
 * Sem Deno, sem banco e sem relógio próprio: o servidor responde com isto e a tela testa com
 * isto. São a mesma função, então o teste não mente.
 */
import { encaixar, lista, MAXIMO_POR_DIA, objeto, um } from "./base.ts";
import { lerFluxo, MODELOS, type Fluxo } from "./fluxo.ts";

export type Dia = { aberto: boolean; de: string; ate: string };
export type Config = {
  publico: "todos" | "leads";
  fuso: string;
  /** Domingo é o 0, como em `Date.getDay`. */
  horario: Dia[];
  /** Horas até o fluxo recomeçar do início, depois de terminar. */
  recomecar_horas: number;
  ia: {
    nome: string; tom: "cordial" | "direto" | "descontraido" | "formal";
    sobre: string; perguntas: { pergunta: string; resposta: string }[]; regras: string;
    modelo: "melhor" | "equilibrio" | "economico"; limite: number;
  };
  equipe: { palavras: string; texto: string; para: string; tarefa: boolean; tag: string; pausa_horas: number };
  fluxo: Fluxo;
};

const util: Dia = { aberto: true, de: "08:00", ate: "18:00" };
export const CONFIG_PADRAO: Config = {
  publico: "todos",
  fuso: "America/Sao_Paulo",
  horario: [{ ...util, aberto: false }, { ...util }, { ...util }, { ...util }, { ...util }, { ...util }, { ...util, aberto: false, ate: "12:00" }],
  recomecar_horas: 24,
  ia: { nome: "", tom: "cordial", sobre: "", perguntas: [], regras: "", modelo: "melhor", limite: 15 },
  equipe: { palavras: "atendente, pessoa, humano, falar com alguém", texto: "Certo! Vou chamar alguém da equipe para continuar com você por aqui.", para: "responsavel", tarefa: true, tag: "", pausa_horas: 24 },
  fluxo: MODELOS[0].fluxo,
};

export const PERGUNTAS_FREQUENTES = 60;

const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v) || min));
export function lerConfig(gravado: unknown): Config {
  const g = objeto(gravado), p = CONFIG_PADRAO;
  const c = encaixar(p, g);
  const ia = encaixar(p.ia, g.ia), equipe = encaixar(p.equipe, g.equipe);
  return {
    publico: um(c.publico, ["todos", "leads"]), fuso: c.fuso, recomecar_horas: entre(c.recomecar_horas, 1, 8760),
    horario: Array.isArray(g.horario) && g.horario.length === 7 ? lista(util, g.horario, 7) : p.horario,
    ia: {
      ...ia, tom: um(ia.tom, ["cordial", "direto", "descontraido", "formal"]), modelo: um(ia.modelo, ["melhor", "equilibrio", "economico"]),
      limite: entre(ia.limite, 1, MAXIMO_POR_DIA), perguntas: lista({ pergunta: "", resposta: "" }, ia.perguntas, PERGUNTAS_FREQUENTES),
    },
    equipe: { ...equipe, pausa_horas: entre(equipe.pausa_horas, 1, 720) },
    fluxo: g.fluxo ? lerFluxo(g.fluxo) : p.fluxo,
  };
}

/** A equipe falou, assumiu ou recebeu a conversa há pouco: o atendente fica calado. */
export function estaComEquipe(p: { pausadoAte: string | null; liberadoEm: string | null; ultimaDaEquipe: string | null; pausaHoras: number; agora: number }): boolean {
  if (p.pausadoAte && Date.parse(p.pausadoAte) > p.agora) return true;
  if (!p.ultimaDaEquipe) return false;
  const falou = Date.parse(p.ultimaDaEquipe);
  return falou > (p.liberadoEm ? Date.parse(p.liberadoEm) : 0) && falou + p.pausaHoras * 3_600_000 > p.agora;
}
