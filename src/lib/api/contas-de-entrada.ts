import { CLIENTE_DO_GOOGLE } from "@/lib/plataforma";

/** Na ordem em que aparecem. "azure" é como o Supabase chama a Microsoft. */
const CONTAS = ["google", "azure"] as const;
export type Conta = (typeof CONTAS)[number];
const CHAVE = "vx-contas-de-entrada";
const soAsNossas = (ligadas: unknown): Conta[] => CONTAS.filter((c) => (ligadas as Record<string, unknown> | null)?.[c] === true && (c !== "google" || !!CLIENTE_DO_GOOGLE));

/** O que valia na última visita: os botões já nascem no lugar e o formulário não pula. */
export function lerContasDoAparelho(): Conta[] {
  try { return soAsNossas(JSON.parse(localStorage.getItem(CHAVE) ?? "{}")); } catch { return []; }
}

/** Pergunta ao Supabase quais estão ligadas. Nulo quando não deu para saber: fica o que já estava. */
export async function contasLigadas(): Promise<Conta[] | null> {
  try {
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } });
    if (!r.ok) return null;
    const contas = soAsNossas(((await r.json()) as { external?: unknown }).external);
    try { localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(contas.map((c) => [c, true])))); } catch { /* Navegação privada. */ }
    return contas;
  } catch { return null; }
}
