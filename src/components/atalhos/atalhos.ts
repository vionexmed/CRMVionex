/** Os atalhos de teclado do CRM: um lugar só, lido por quem executa e por quem mostra a lista. */

/** Depois de G ("ir para"), a letra da página. Um teste garante que toda página da lateral tem a sua. */
export const LETRA_DA_PAGINA: Record<string, string> = {
  "/dashboard": "p",
  "/agente": "i",
  "/activities": "a",
  "/contacts": "c",
  "/companies": "e",
  "/deals": "n",
  "/produtos": "d",
  "/orcamentos": "o",
  "/atendimento": "t",
  "/reports": "r",
};

export const EVENTO_ABRIR_NOVO = "vx:abrir-novo";
export const EVENTO_ABRIR_AGENTE = "vx:abrir-agente";

const CHAVE = "vx-atalhos-de-uma-tecla";

/**
 * Atalho de uma tecla só atrapalha quem dita ou usa controle por voz: a pessoa pode desligar
 * (WCAG 2.1.4). Os que levam Ctrl/⌘ continuam valendo.
 */
export function atalhosDeUmaTecla(): boolean {
  try { return window.localStorage.getItem(CHAVE) !== "0"; } catch { return true; }
}
export function ligarAtalhosDeUmaTecla(ligados: boolean) {
  try { window.localStorage.setItem(CHAVE, ligados ? "1" : "0"); } catch { /* vale o padrão */ }
}

export const estaEscrevendo = (alvo: EventTarget | null) => alvo instanceof HTMLElement
  && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));

/** A tecla sozinha, fora de um campo e com os atalhos ligados. */
export const teclaSolta = (e: KeyboardEvent) =>
  !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && !e.repeat
  && !estaEscrevendo(e.target) && atalhosDeUmaTecla();

/** Com um diálogo, uma ficha ou um menu aberto, a tecla é dele. */
export const temSobreposicao = () =>
  !!document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper] [role="listbox"]');

const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export type LinhaDeAtalho = { teclas: string[]; faz: string };
export const COMANDO = MAC ? "⌘" : "Ctrl";
