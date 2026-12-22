import { supabase } from "@/integrations/supabase/client";
import { TABLES } from "@/lib/constants";
import { buscarEmBlocos } from "@/lib/paginar";
import type { Database } from "@/integrations/supabase/types";

type Activity = Database["public"]["Tables"]["activities"]["Row"];
type ActivityInsert = Database["public"]["Tables"]["activities"]["Insert"];
type ActivityUpdate = Database["public"]["Tables"]["activities"]["Update"];

export type { Activity, ActivityInsert, ActivityUpdate };

export const activitiesApi = {
  listByDeal: async (dealId: string): Promise<Activity[]> => {
    const { data, error } = await supabase
      .from(TABLES.ACTIVITIES)
      .select("*")
      .eq("deal_id", dealId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  /**
   * O último contato de cada pessoa: a atividade CONCLUÍDA mais recente, como na visão
   * `contatos_com_ultimo_contato` (uma tarefa para sexta não é contato feito). Em blocos:
   * numa consulta só o PostgREST corta em 1000 e quem ficou depois do corte aparecia
   * como "Sem contato".
   */
  lastPerContact: async (orgId: string): Promise<Map<string, Date>> => {
    const linhas = await buscarEmBlocos((de, ate) => supabase
      .from(TABLES.ACTIVITIES)
      .select("contact_id,completed_at")
      .eq("org_id", orgId)
      .not("contact_id", "is", null)
      .not("completed_at", "is", null)
      .order("completed_at", { ascending: false })
      .order("id")
      .range(de, ate));

    const map = new Map<string, Date>();
    for (const a of linhas) {
      // Vem da mais nova para a mais antiga: a primeira de cada pessoa é a que vale.
      if (a.contact_id && a.completed_at && !map.has(a.contact_id)) map.set(a.contact_id, new Date(a.completed_at));
    }
    return map;
  },

  /**
   * Em blocos. Com o teto de 1000 e a ordem pelo prazo mais antigo, a base cheia mostrava
   * só o passado: as atividades de hoje em diante eram as cortadas.
   */
  list: async (orgId: string, type?: Activity["type"]): Promise<Activity[]> =>
    buscarEmBlocos<Activity>((de, ate) => {
      const base = supabase.from(TABLES.ACTIVITIES).select("*").eq("org_id", orgId);
      return (type ? base.eq("type", type) : base)
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("id")
        .range(de, ate);
    }),

  create: async (activity: ActivityInsert): Promise<Activity> => {
    const { data, error } = await supabase
      .from(TABLES.ACTIVITIES)
      .insert(activity)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  update: async (id: string, activity: ActivityUpdate): Promise<Activity> => {
    const { data, error } = await supabase
      .from(TABLES.ACTIVITIES)
      .update(activity)
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  /*
    Apagar CONFERINDO o que saiu.

    O PostgREST não trata linha recusada pela RLS como erro: ele apaga zero
    linhas e devolve sucesso. Sem o `.select()`, a tela mostrava "Atividade
    excluída", recarregava a lista, e a nota continuava lá -- sem nada dizendo
    por quê. É a mesma família de falha silenciosa que o CLAUDE.md registra em
    filtro que para de filtrar.

    Com o `.select()` sabemos quantas linhas realmente saíram, e a diferença
    vira frase em vez de mistério.
  */
  deleteMany: async (ids: string[]): Promise<void> => {
    const { data, error } = await supabase
      .from(TABLES.ACTIVITIES)
      .delete()
      .in("id", ids)
      .select("id");
    if (error) throw error;

    const saiu = data?.length ?? 0;
    if (saiu < ids.length) {
      throw new Error(
        ids.length === 1
          ? "Você não pode excluir esta atividade."
          : `${ids.length - saiu} de ${ids.length} não puderam ser excluídas.`,
      );
    }
  },
};
