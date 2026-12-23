import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { chamarFuncao } from "@/lib/api/funcoes";
import type { Config } from "@/lib/atendente";

const chaves = {
  config: (org: string) => ["atendente", org, "config"] as const,
  estado: (org: string) => ["atendente", org, "estado"] as const,
  noInstagram: (org: string) => ["atendente", org, "instagram"] as const,
  conversa: (org: string, telefone: string) => ["atendente", org, "conversa", telefone] as const,
};

/** A configuração inteira. Só quem administra consegue ler. */
export function useAtendente() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.config(orgId ?? ""), enabled: !!orgId,
    queryFn: async () => (await supabase.from("atendentes").select("ligado, config, respostas, ultima_em, ultimo_erro").eq("org_id", orgId!).maybeSingle().throwOnError()).data,
  });
}

/** Ligado ou não, e de onde vem a chave da IA. Qualquer pessoa da equipe lê. */
export function useEstadoDoAtendente() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.estado(orgId ?? ""), enabled: !!orgId, staleTime: 60_000,
    queryFn: async () => (await supabase.rpc("estado_do_atendente", { _org_id: orgId! }).throwOnError()).data?.[0] ?? null,
  });
}

/** Há algum fluxo do Instagram ligado? A lista só quem administra lê; isto, qualquer pessoa da equipe. */
export function useTemFluxoNoInstagram(ativo: boolean) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.noInstagram(orgId ?? ""), enabled: !!orgId && ativo, staleTime: 60_000,
    queryFn: async () => (await supabase.rpc("tem_fluxo_no_instagram", { _org_id: orgId! }).throwOnError()).data ?? false,
  });
}

export function useSalvarAtendente() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (mudanca: { ligado: boolean; config: Config }) => {
      await supabase.from("atendentes")
        .upsert({ org_id: orgId!, ligado: mudanca.ligado, config: mudanca.config as unknown as Json }, { onConflict: "org_id" }).throwOnError();
    },
    onSettled: () => cache.invalidateQueries({ queryKey: ["atendente", orgId!] }),
  });
}

export function useChaveDaIa() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (chave: string | null) => chamarFuncao("atendente", chave === null ? { acao: "remover_chave" } : { acao: "chave", chave }),
    onSettled: () => cache.invalidateQueries({ queryKey: chaves.estado(orgId!) }),
  });
}

/** Se a equipe assumiu ou devolveu esta conversa. `telefone` já na forma canônica; no Instagram, `ig:` e o id da pessoa. */
export function useConversaDoAtendente(telefone: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.conversa(orgId ?? "", telefone ?? ""), enabled: !!orgId && !!telefone, refetchInterval: 30_000,
    queryFn: async () => (await supabase.from("atendente_conversas").select("pausado_ate, liberado_em").eq("org_id", orgId!).eq("telefone", telefone!).maybeSingle().throwOnError()).data,
  });
}

export function usePassarConversa() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (p: { telefone: string; equipe: boolean }) => { await supabase.rpc("conversa_com_equipe", { _telefone: p.telefone, _equipe: p.equipe }).throwOnError(); },
    onSettled: (_r, _e, p) => cache.invalidateQueries({ queryKey: chaves.conversa(orgId!, p.telefone) }),
  });
}
