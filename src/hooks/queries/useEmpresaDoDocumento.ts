import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";
import { empresaDeSettings } from "@/lib/empresa-documento";
import { organizacaoKey } from "./useOrganizacao";

export const empresaKey = (orgId: string) => [...organizacaoKey(orgId), "empresa"] as const;

/** A empresa emitente dos orçamentos (`organizations.settings.empresa`). Grava-se por `useSalvarOrganizacao`. */
export function useEmpresaDoDocumento() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: empresaKey(orgId ?? ""),
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organizations").select("name, settings").eq("id", orgId!).maybeSingle();
      if (error) throw error;
      return { nome: data?.name ?? "", empresa: empresaDeSettings(data?.settings) };
    },
  });
}
