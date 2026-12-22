import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

type Ajustes = Record<string, Json>;
export const organizacaoKey = (orgId: string) => ["organizations", orgId] as const;

async function lerOrganizacao(orgId: string) {
  const { data } = await supabase.from("organizations").select("name, settings").eq("id", orgId).maybeSingle().throwOnError();
  const settings = (data?.settings && typeof data.settings === "object" ? data.settings : {}) as Ajustes;
  return { nome: data?.name ?? "", settings };
}

export function useOrganizacao() {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [...organizacaoKey(orgId ?? ""), "geral"], enabled: !!orgId, queryFn: () => lerOrganizacao(orgId!) });
}

/**
 * Grava nome e ajustes da empresa.
 *
 * `settings` é UM json com moeda, segmentos e dados do documento, editado por três formulários.
 * Os ajustes são relidos na hora de gravar e só as chaves enviadas mudam: com a cópia que a
 * tela tinha ao abrir, salvar a moeda apagava o CNPJ recém-cadastrado no cartão ao lado.
 *
 * O UPDATE é só do proprietário, e a RLS recusa em SILÊNCIO (zero linhas, sem erro): por isso
 * o `select` confere a linha devolvida.
 */
export function useSalvarOrganizacao() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ nome, settings }: { nome?: string; settings: Ajustes }) => {
      const atual = await lerOrganizacao(orgId!);
      const { data } = await supabase.from("organizations")
        .update({ ...(nome === undefined ? {} : { name: nome }), settings: { ...atual.settings, ...settings } as Json })
        .eq("id", orgId!).select("id").throwOnError();
      if (!data || data.length === 0) throw { message: "Só o proprietário da conta pode alterar os dados da empresa." };
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: organizacaoKey(orgId ?? "") }),
  });
}
