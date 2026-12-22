import { createContext, useContext } from "react";

export type PedidoDeLigacao = { contato: string; negocio?: string | null; nome: string };

export type EstadoDaChamada = { nome: string; fase: "preparando" | "chamando" | "falando"; desde?: number; mudo: boolean; gravando: boolean };

export const ContextoDoTelefone = createContext<((pedido: PedidoDeLigacao) => void) | null>(null);

/** Liga pelo navegador. Nulo quando a empresa não conectou o telefone: a tela não mostra o botão. */
export const useLigar = () => useContext(ContextoDoTelefone);

/** 95 → "1:35". */
export function relogio(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** O que a pessoa pode fazer a respeito, em vez do código da operadora. */
export function motivoDaFalha(e: unknown): string {
  const { code, name, message } = (e ?? {}) as { code?: number; name?: string; message?: string };
  if (code === 31401 || code === 31208 || name === "NotAllowedError") return "Permita o uso do microfone neste site e tente de novo.";
  if (code === 31402 || name === "NotFoundError") return "Nenhum microfone encontrado neste computador.";
  if (code === 20104 || code === 20101) return "O acesso ao telefone venceu. Ligue de novo.";
  if (code && code >= 53000 && code < 54000) return "A conexão com a internet caiu.";
  return !code && message ? message : "A operadora não completou a ligação.";
}
