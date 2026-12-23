import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";

/** Onde ficam as respostas pela metade do Atendimento, uma por conversa. */
export const chaveDosRascunhos = (userId: string | undefined) => `atendimento:${userId ?? ""}`;
export const EVENTO_DO_RASCUNHO = "vx:rascunho-do-atendimento";
export type RascunhoDeFora = { conversa: string; texto: string };

/** O que a pessoa já tinha escrito fica, e o novo entra embaixo. */
export const juntarAoRascunho = (antes: string | undefined, texto: string) =>
  (!antes?.trim() || antes.includes(texto) ? antes?.trim() ? antes : texto : `${antes.trimEnd()}\n\n${texto}`);

/** Deixa o texto no campo de uma conversa, com o Atendimento aberto ou não. Quem envia é a pessoa. */
export function colocarNoAtendimento(userId: string | undefined, { conversa, texto }: RascunhoDeFora) {
  const chave = chaveDosRascunhos(userId);
  const antes = lerRascunho<Record<string, string>>(chave, {});
  guardarRascunho(chave, { ...antes, [conversa]: juntarAoRascunho(antes[conversa], texto) });
  window.dispatchEvent(new CustomEvent<RascunhoDeFora>(EVENTO_DO_RASCUNHO, { detail: { conversa, texto } }));
}
