import { supabase } from "@/integrations/supabase/client";
import { TABLES } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { buscarEmBlocos } from "@/lib/paginar";

type Company = Database["public"]["Tables"]["companies"]["Row"];
type CompanyInsert = Database["public"]["Tables"]["companies"]["Insert"];
type CompanyUpdate = Database["public"]["Tables"]["companies"]["Update"];

export const companiesApi = {
  getById: async (orgId: string, id: string, signal?: AbortSignal): Promise<Company | null> => {
    if (!orgId || !id) return null;
    const query = supabase.from(TABLES.COMPANIES).select("*").eq("org_id", orgId).eq("id", id);
    if (signal) query.abortSignal(signal);
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    return data;
  },

  /** Em blocos: o PostgREST corta em 1000 linhas sem avisar. */
  list: async (orgId: string): Promise<Company[]> =>
    buscarEmBlocos<Company>((inicio, fim) =>
      supabase.from(TABLES.COMPANIES).select("*").eq("org_id", orgId).order("id").range(inicio, fim)),

  create: async (company: CompanyInsert): Promise<Company> => {
    const { data, error } = await supabase.from(TABLES.COMPANIES).insert(company).select().single();
    if (error) throw error;
    return data;
  },

  update: async (id: string, company: CompanyUpdate): Promise<Company> => {
    const { data, error } = await supabase.from(TABLES.COMPANIES).update(company).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  /** O que está ligado a estas empresas, para a tela dizer antes de excluir. */
  contarVinculos: async (ids: string[]): Promise<{ contatos: number; negocios: number }> => {
    const [c, d] = await Promise.all([
      supabase.from(TABLES.CONTACTS).select("id", { count: "exact", head: true }).in("company_id", ids),
      supabase.from(TABLES.DEALS).select("id", { count: "exact", head: true }).in("company_id", ids),
    ]);
    if (c.error) throw c.error;
    if (d.error) throw d.error;
    return { contatos: c.count ?? 0, negocios: d.count ?? 0 };
  },

  /**
   * Exclui empresas e devolve QUANTAS saíram.
   *
   * `deals.company_id` e `activities.company_id` não têm ON DELETE: com um negócio
   * ligado, o Postgres recusava e a tela não dizia nada. O negócio e a atividade não são
   * da empresa, só apontam para ela, então são desligados antes em vez de apagados.
   *
   * A contagem vem do banco porque a regra de acesso (só admin exclui) não dá erro: apaga
   * zero linhas e responde sucesso.
   */
  deleteMany: async (ids: string[]): Promise<number> => {
    const { error: eNegocios } = await supabase.from(TABLES.DEALS).update({ company_id: null }).in("company_id", ids);
    if (eNegocios) throw eNegocios;
    const { error: eAtividades } = await supabase.from("activities").update({ company_id: null }).in("company_id", ids);
    if (eAtividades) throw eAtividades;
    const { data, error } = await supabase.from(TABLES.COMPANIES).delete().in("id", ids).select("id");
    if (error) throw error;
    return data?.length ?? 0;
  },
};
