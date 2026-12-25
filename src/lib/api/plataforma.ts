import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { empresaDeSettings, type DadosDaEmpresa } from "@/lib/empresa-documento";
import { gravar } from "@/lib/erro-supabase";
import { marcaDeSettings, type Marca } from "@/lib/marca-da-empresa";
import type { Origem } from "@/lib/origem";
import { lerPerfil, SEM_NOME, type PerfilDaEmpresa } from "@/lib/perfil-da-empresa";
import type { Recurso } from "./acesso";

/** O que a empresa contou de si: nas boas-vindas e nos dados que põe nos orçamentos. */
export type Cadastro = { marca: Marca; moeda: string; perfil: PerfilDaEmpresa; documento: DadosDaEmpresa };

/** Uma empresa cliente, em números e com o cadastro dela. Conversa, contato e negócio não saem do banco. */
export type EmpresaCliente = Database["public"]["Functions"]["plataforma_empresas"]["Returns"][number] & {
  origem?: Origem;
  /** Sem ele, o banco ainda não tem a função que o entrega: a tela não afirma que falta preencher. */
  cadastro?: Cadastro;
};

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
  e.nome.trim() && e.nome !== SEM_NOME ? e.nome : e.dono_nome?.trim() ? `Empresa de ${e.dono_nome.trim()}` : "Sem nome";

export type NumerosDosAnuncios = { meta: string; google: string; cadastro: string };

/** Quem pode abrir a Plataforma: já com conta (`tem_conta`) ou ainda só convidado pelo e-mail. */
export type AcessoDaPlataforma = Database["public"]["Functions"]["plataforma_acessos"]["Returns"][number];
/** Aceitam o número solto ou o trecho de código que a Meta e o Google mandam copiar. Vazio: não reconhecido. */
export const lerPixel = (t: string) => t.match(/(?:^|\D)(\d{8,20})(?!\d)/)?.[1] ?? "";
export const lerTagDoGoogle = (t: string) => t.toUpperCase().match(/\b(?:AW|GT|G)-[A-Z0-9]{4,20}\b/)?.[0] ?? "";
export const lerCadastroDoGoogle = (t: string) => t.match(/\bAW-\d{4,20}\/[\w-]{4,60}/)?.[0] ?? "";

export const plataformaApi = {
  medicao: async (): Promise<NumerosDosAnuncios> => ({ meta: "", google: "", cadastro: "", ...((await supabase.rpc("medicao_da_plataforma").throwOnError()).data as Partial<NumerosDosAnuncios>) }),
  medir: ({ meta, google, cadastro }: NumerosDosAnuncios) => gravar(supabase.rpc("plataforma_medir", { _meta: meta, _google: google, _cadastro: cadastro })),
  empresas: async (): Promise<EmpresaCliente[]> => {
    const [empresas, origens, cadastros] = await Promise.all([supabase.rpc("plataforma_empresas").throwOnError(), supabase.rpc("plataforma_origens"), supabase.rpc("plataforma_cadastros")]);
    const de = new Map((origens.data ?? []).map((o) => [o.org_id, o.origem as Origem]));
    const contou = new Map((cadastros.data ?? []).map((c): [string, Cadastro] => [c.org_id, {
      marca: marcaDeSettings({ marca: c.marca }), moeda: c.moeda ?? "", perfil: lerPerfil(c.perfil), documento: empresaDeSettings({ empresa: c.documento }),
    }]));
    return (empresas.data ?? []).map((e) => ({ ...e, origem: de.get(e.id), cadastro: contou.get(e.id) }));
  },
  empresa: async (id: string) => (await supabase.rpc("plataforma_empresa", { _org: id }).throwOnError()).data as unknown as DetalheDaEmpresa,
  /** Bytes que o banco inteiro ocupa. */
  banco: async () => (await supabase.rpc("plataforma_banco").throwOnError()).data ?? 0,
  acessos: async (): Promise<AcessoDaPlataforma[]> => (await supabase.rpc("plataforma_acessos").throwOnError()).data ?? [],
  darAcesso: (email: string) => gravar(supabase.rpc("plataforma_dar_acesso", { _email: email })),
  tirarAcesso: (email: string) => gravar(supabase.rpc("plataforma_tirar_acesso", { _email: email })),
  bloquear: (id: string, bloqueada: boolean, recado?: string) => gravar(supabase.rpc("plataforma_bloquear", { _org: id, _bloqueada: bloqueada, _recado: recado })),
  recurso: (id: string, recurso: Recurso, ligado: boolean) => gravar(supabase.rpc("plataforma_recurso", { _org: id, _recurso: recurso, _ligado: ligado })),
  ia: (id: string, ligada: boolean, sugestoes: number, agente: number) => gravar(supabase.rpc("plataforma_ia", { _org: id, _ligada: ligada, _sugestoes: sugestoes, _agente: agente })),
};
