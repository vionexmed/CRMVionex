import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { CampoExtra, EntidadeComCampos } from "@/lib/campos-extras";

export const camposKey = (orgId: string | null) => ["campos-personalizados", orgId] as const;

/** Todos os campos que a empresa criou em Configurações. */
export function useDefinicoesDeCampos() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: camposKey(orgId),
    enabled: !!orgId,
    queryFn: async (): Promise<CampoExtra[]> =>
      (await supabase.from("custom_field_definitions").select("*").eq("org_id", orgId!).order("field_order").throwOnError()).data ?? [],
  });
}

/** Os campos de uma ficha. Vazio enquanto carrega: a ficha não espera por eles. */
export function useCamposPersonalizados(entidade: EntidadeComCampos): CampoExtra[] {
  const { data } = useDefinicoesDeCampos();
  return useMemo(() => (data ?? []).filter((c) => c.entity_type === entidade), [data, entidade]);
}
