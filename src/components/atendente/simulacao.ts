import { estaAberto, type Config, type Modulo } from "@/lib/atendente";

export type Momento = "agora" | "aberto" | "fechado";

export const NOME_DO_MODULO: Record<Modulo, string> = {
  boas_vindas: "Boas-vindas", fora_do_horario: "Fora do horário", menu: "Menu", resposta: "Resposta pronta", ia: "IA", equipe: "Passar para a equipe",
};

/** Agora, ou o próximo instante em que a empresa está aberta (ou fechada). Sem nenhum na semana, agora mesmo. */
export function momento(c: Config, quando: Momento, agora = new Date()): Date {
  if (quando === "agora") return agora;
  for (let i = 0; i < 7 * 48; i++) {
    const t = new Date(agora.getTime() + i * 30 * 60_000);
    if (estaAberto(c, t) === (quando === "aberto")) return t;
  }
  return agora;
}
