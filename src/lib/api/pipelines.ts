import { supabase } from "@/integrations/supabase/client";
import { TABLES } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";

type Pipeline = Database["public"]["Tables"]["pipelines"]["Row"];
type Stage = Database["public"]["Tables"]["pipeline_stages"]["Row"];

export const pipelinesApi = {
  list: async (orgId: string): Promise<Pipeline[]> => {
    const { data, error } = await supabase
      .from(TABLES.PIPELINES)
      .select("*")
      .eq("org_id", orgId)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },

  stages: async (orgId: string): Promise<Stage[]> => {
    const { data, error } = await supabase
      .from(TABLES.PIPELINE_STAGES)
      .select("*")
      .eq("org_id", orgId)
      .order("order");
    if (error) throw error;
    return data;
  },

  /**
   * Uma etapa nova no FIM do funil (o "+ Nova coluna" do quadro). Insere uma
   * linha só, sem reescrever a ordem das outras: a etapa de entrada continua
   * sendo a de menor `order`.
   */
  criarEtapa: async (orgId: string, pipelineId: string, nome: string, ordem: number, cor: string): Promise<void> => {
    const { data, error } = await supabase
      .from(TABLES.PIPELINE_STAGES)
      .insert({ org_id: orgId, pipeline_id: pipelineId, name: nome, order: ordem, color: cor, win_probability: 0 })
      .select("id");
    if (error) throw error;
    // O RLS recusa em silêncio: sem linha devolvida, nada foi criado.
    if (!data || data.length === 0) throw new Error("Sem permissão para criar etapas neste funil.");
  },
};
