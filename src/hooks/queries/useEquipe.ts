import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";

export const equipeKey = (orgId: string) => ["equipe", orgId] as const;

export type Papel = "owner" | "admin" | "member";
export type Pessoa = { id: string; nome: string; email: string; cargo: string; papel: Papel; recebeLeads: boolean };

/** Pessoas, convites abertos e equipes, numa leitura só: a tela mostra os três juntos. */
export function useEquipe() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: equipeKey(orgId ?? ""),
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => {
      const [perfis, papeis, convites, equipes, vinculos] = await Promise.all([
        supabase.from("profiles").select("id, name, email, title").eq("org_id", orgId!).order("name").throwOnError(),
        supabase.from("user_roles").select("user_id, role, receives_leads").eq("org_id", orgId!).throwOnError(),
        supabase.from("invitations").select("id, email, role, created_at").eq("org_id", orgId!).is("accepted_at", null).order("created_at", { ascending: false }).throwOnError(),
        supabase.from("teams").select("id, name").eq("org_id", orgId!).order("name").throwOnError(),
        supabase.from("team_members").select("team_id, user_id").throwOnError(),
      ]);
      const papelDe = new Map((papeis.data ?? []).map((p) => [p.user_id, p]));
      const pessoas: Pessoa[] = (perfis.data ?? []).map((p) => {
        const r = papelDe.get(p.id);
        return {
          id: p.id, nome: p.name || p.email || "Sem nome", email: p.email ?? "", cargo: p.title ?? "",
          papel: (r?.role as Papel | undefined) ?? "member",
          // Quem não tem linha em user_roles não está no rodízio de jeito nenhum.
          recebeLeads: r ? r.receives_leads !== false : false,
        };
      });
      return { pessoas, convites: convites.data ?? [], equipes: equipes.data ?? [], vinculos: vinculos.data ?? [] };
    },
  });
}
