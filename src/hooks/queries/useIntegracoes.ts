import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";

export const integracoesKey = (orgId: string) => ["integracoes", orgId] as const;

export interface Integracao {
  id: string;
  provider: string;
  is_active: boolean | null;
  /** Só o que identifica (conta, dias). Token e webhook moram em `org_secrets`, que o navegador não lê. */
  config: Record<string, unknown>;
}

export interface ContaDeEmail {
  id: string;
  email_address: string | null;
  connected_at: string | null;
  /** Nulo = saudável. Preenchido quando a renovação falha ou a credencial da empresa muda. */
  invalid_since: string | null;
  invalid_reason: string | null;
}

/** Meta Ads e Slack: o que está ligado e com qual ajuste. */
export function useIntegracao(provider: "meta" | "slack") {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "configuracoes"],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase.from("integration_configs").select("id, provider, config, is_active").eq("org_id", orgId!).throwOnError();
      return (data ?? []) as unknown as Integracao[];
    },
    select: (lista) => lista.find((c) => c.provider === provider) ?? null,
  });
}

/**
 * A credencial do Google, perguntada ao servidor: `gmail-get-defaults` usa o mesmo resolvedor do
 * envio e nunca devolve o segredo, só se ele existe. Ler a tabela acusava falta de credencial
 * quando ela estava certa no servidor.
 */
export function useCredencialDoGoogle() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "google"],
    enabled: !!orgId,
    retry: false,
    queryFn: () => chamarFuncao<{ client_id?: string; client_secret_configured?: boolean; origem?: string }>("gmail-get-defaults"),
    select: (d) => ({ configurada: !!(d?.client_id && d.client_secret_configured), origem: d?.origem ?? null }),
  });
}

/** Contas do Gmail da equipe. A RLS mostra todas ao administrador e, aos demais, só a própria. */
export function useContasDeEmailDaEquipe() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "contas-de-email"],
    enabled: !!orgId,
    queryFn: async () => {
      const { data } = await supabase.from("email_connections")
        .select("id, email_address, connected_at, invalid_since, invalid_reason")
        .eq("org_id", orgId!).eq("is_active", true).order("email_address").throwOnError();
      return (data ?? []) as ContaDeEmail[];
    },
  });
}

export function useRelerIntegracoes() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useCallback(() => cache.invalidateQueries({ queryKey: integracoesKey(orgId ?? "") }), [cache, orgId]);
}
