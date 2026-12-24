import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import type { Origem } from "@/lib/origem";
import { lerPerfil, SEM_NOME, type PerfilDaEmpresa } from "@/lib/perfil-da-empresa";
import type { Recurso } from "./acesso";

/** Uma empresa cliente, só em números. Conversa, contato e negócio dela não saem do banco. */
export type EmpresaCliente = Database["public"]["Functions"]["plataforma_empresas"]["Returns"][number] & { origem?: Origem };

export type DetalheDaEmpresa = {
  pessoas: { id: string; nome: string | null; email: string | null; papel: string | null; ultimo_acesso: string | null }[];
  /** Nos últimos 30 dias. */
  uso: Record<Exclude<Recurso, "api">, number>;
  registro: { acao: string; em: string }[];
  /** O que a empresa contou nas boas-vindas. */
  perfil: PerfilDaEmpresa;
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
  e.nome.trim() && e.nome !== SEM_NOME ? e.nome : e.dono_nome?.trim() ? `Empresa de ${e.dono_nome.trim()}` : "Sem nome";

export type NumerosDosAnuncios = { meta: string; google: string; cadastro: string };
/** Aceitam o número solto ou o trecho de código que a Meta e o Google mandam copiar. Vazio: não reconhecido. */
export const lerPixel = (t: string) => t.match(/(?:^|\D)(\d{8,20})(?!\d)/)?.[1] ?? "";
export const lerTagDoGoogle = (t: string) => t.toUpperCase().match(/\b(?:AW|GT|G)-[A-Z0-9]{4,20}\b/)?.[0] ?? "";
export const lerCadastroDoGoogle = (t: string) => t.match(/\bAW-\d{4,20}\/[\w-]{4,60}/)?.[0] ?? "";

export const plataformaApi = {
  medicao: async (): Promise<NumerosDosAnuncios> => ({ meta: "", google: "", cadastro: "", ...((await supabase.rpc("medicao_da_plataforma").throwOnError()).data as Partial<NumerosDosAnuncios>) }),
  medir: ({ meta, google, cadastro }: NumerosDosAnuncios) => gravar(supabase.rpc("plataforma_medir", { _meta: meta, _google: google, _cadastro: cadastro })),
  empresas: async (): Promise<EmpresaCliente[]> => {
    const [empresas, origens] = await Promise.all([supabase.rpc("plataforma_empresas").throwOnError(), supabase.rpc("plataforma_origens")]);
    const de = new Map((origens.data ?? []).map((o) => [o.org_id, o.origem as Origem]));
    return (empresas.data ?? []).map((e) => ({ ...e, origem: de.get(e.id) }));
  },
  empresa: async (id: string): Promise<DetalheDaEmpresa> => {
    const d = (await supabase.rpc("plataforma_empresa", { _org: id }).throwOnError()).data as unknown as DetalheDaEmpresa;
    return { ...d, perfil: lerPerfil(d.perfil) };
  },
  /** Bytes que o banco inteiro ocupa. */
  banco: async () => (await supabase.rpc("plataforma_banco").throwOnError()).data ?? 0,
  bloquear: (id: string, bloqueada: boolean, recado?: string) => gravar(supabase.rpc("plataforma_bloquear", { _org: id, _bloqueada: bloqueada, _recado: recado })),
  recurso: (id: string, recurso: Recurso, ligado: boolean) => gravar(supabase.rpc("plataforma_recurso", { _org: id, _recurso: recurso, _ligado: ligado })),
  ia: (id: string, ligada: boolean, sugestoes: number, agente: number) => gravar(supabase.rpc("plataforma_ia", { _org: id, _ligada: ligada, _sugestoes: sugestoes, _agente: agente })),
};
