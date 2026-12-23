import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import type { Recurso } from "./acesso";

/** Uma empresa cliente, só em números. Conversa, contato e negócio dela não saem do banco. */
export type EmpresaCliente = Database["public"]["Functions"]["plataforma_empresas"]["Returns"][number];

export type DetalheDaEmpresa = {
  pessoas: { id: string; nome: string | null; email: string | null; papel: string | null; ultimo_acesso: string | null }[];
  /** Nos últimos 30 dias. */
  uso: Record<Exclude<Recurso, "api">, number>;
  registro: { acao: string; em: string }[];
};

const DIA = 86_400_000;
/** Sem ninguém entrar há mais que isto, a empresa está parada. */
export const DIAS_PARADA = 7;

export type Situacao = "ativa" | "parada" | "bloqueada";
export function situacaoDe(e: Pick<EmpresaCliente, "bloqueada" | "ultimo_acesso">, agora = Date.now()): Situacao {
  if (e.bloqueada) return "bloqueada";
  return e.ultimo_acesso && agora - Date.parse(e.ultimo_acesso) <= DIAS_PARADA * DIA ? "ativa" : "parada";
}

/** Quem se cadastra sem dizer o nome da empresa fica com o nome padrão: o e-mail é o que a distingue. */
export const nomeDaEmpresa = (e: Pick<EmpresaCliente, "nome" | "dono_nome">) =>
  e.nome.trim() && e.nome !== "Minha Empresa" ? e.nome : e.dono_nome?.trim() ? `Empresa de ${e.dono_nome.trim()}` : "Sem nome";

export const plataformaApi = {
  empresas: async () => (await supabase.rpc("plataforma_empresas").throwOnError()).data ?? [],
  empresa: async (id: string) => (await supabase.rpc("plataforma_empresa", { _org: id }).throwOnError()).data as unknown as DetalheDaEmpresa,
  /** Bytes que o banco inteiro ocupa. */
  banco: async () => (await supabase.rpc("plataforma_banco").throwOnError()).data ?? 0,
  bloquear: (id: string, bloqueada: boolean, recado?: string) => gravar(supabase.rpc("plataforma_bloquear", { _org: id, _bloqueada: bloqueada, _recado: recado })),
  recurso: (id: string, recurso: Recurso, ligado: boolean) => gravar(supabase.rpc("plataforma_recurso", { _org: id, _recurso: recurso, _ligado: ligado })),
  ia: (id: string, ligada: boolean, sugestoes: number, agente: number) => gravar(supabase.rpc("plataforma_ia", { _org: id, _ligada: ligada, _sugestoes: sugestoes, _agente: agente })),
};
