import { supabase } from "@/integrations/supabase/client";

/** O que o dono da plataforma pode desligar numa empresa. A IA fica à parte: é do plano, e tem limite. */
export const RECURSOS = ["whatsapp", "instagram", "email", "ligacao", "orcamento", "api"] as const;
export type Recurso = (typeof RECURSOS)[number];

export type Acesso = {
  /** A empresa inteira está suspensa: nenhuma tela abre. */
  bloqueada: boolean;
  recado: string | null;
  desligados: Recurso[];
  /** Esta conta opera a plataforma, e abre a página Plataforma. */
  plataforma: boolean;
};

export const LIVRE: Acesso = { bloqueada: false, recado: null, desligados: [], plataforma: false };
export const chaveDoAcesso = (userId: string) => ["acesso", userId] as const;

/** Quem barra de verdade é o banco e as funções; isto só faz a tela contar o que houve. */
export async function lerAcesso(): Promise<Acesso> {
  const { data, error } = await supabase.rpc("meu_acesso");
  // Site publicado antes do banco: sem a função, ninguém está bloqueado.
  if (error) {
    if (["42883", "PGRST202"].includes(error.code)) return LIVRE;
    throw error;
  }
  const a = (data ?? {}) as Partial<Acesso>;
  return {
    bloqueada: a.bloqueada === true, recado: a.recado || null, plataforma: a.plataforma === true,
    desligados: Array.isArray(a.desligados) ? RECURSOS.filter((r) => a.desligados!.includes(r)) : [],
  };
}
