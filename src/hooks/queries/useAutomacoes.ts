import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { ChaveDaAutomacao } from "@/lib/automacoes-prontas";

const chave = (orgId: string) => ["automacoes-prontas", orgId] as const;

export function useAutomacoes() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chave(orgId ?? ""), enabled: !!orgId,
    queryFn: async () => (await supabase.from("automacoes_prontas").select("*").eq("org_id", orgId!).limit(20).throwOnError()).data ?? [],
  });
}

export function useSalvarAutomacao() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (a: { chave: ChaveDaAutomacao; ligada: boolean; ajustes: unknown }) => {
      await supabase.from("automacoes_prontas")
        .upsert({ org_id: orgId!, chave: a.chave, ligada: a.ligada, ajustes: a.ajustes as Json }, { onConflict: "org_id,chave" }).throwOnError();
    },
    onSettled: () => cache.invalidateQueries({ queryKey: chave(orgId!) }),
  });
}
