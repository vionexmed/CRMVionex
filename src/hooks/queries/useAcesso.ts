import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { chaveDoAcesso, lerAcesso, LIVRE, type Acesso, type Recurso } from "@/lib/api/acesso";

const MINUTO = 60_000;

/** O que a empresa desta pessoa pode usar. Já vem lido com o perfil (`AuthContext`). */
export function useAcesso(): Acesso {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: chaveDoAcesso(user?.id ?? ""), enabled: !!user, queryFn: lerAcesso, staleTime: MINUTO, refetchOnWindowFocus: true,
    // O tempo real avisa na hora; isto é para quando ele não chega.
    refetchInterval: (q) => (q.state.data?.bloqueada ? MINUTO : 5 * MINUTO),
  });
  return data ?? LIVRE;
}

export const useRecursoDesligado = (recurso: Recurso) => useAcesso().desligados.includes(recurso);

/** Uma vez só, na casca: bloquear ou liberar vale na hora, com o CRM aberto. */
export function useAcessoAoVivo() {
  const { user, refreshProfile } = useAuth();
  const { orgId } = useOrg();
  const { bloqueada } = useAcesso();
  const cache = useQueryClient();
  const userId = user?.id;

  useEffect(() => {
    if (!orgId || !userId) return;
    const canal = supabase.channel(`acesso:${orgId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "empresa_acesso", filter: `org_id=eq.${orgId}` }, () => {
        void cache.invalidateQueries({ queryKey: chaveDoAcesso(userId) });
        void cache.invalidateQueries({ queryKey: ["ia-ligada", orgId] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(canal); };
  }, [orgId, userId, cache]);

  // Enquanto bloqueada, o banco respondia vazio a tudo, até ao papel da pessoa: liberou, relê.
  const estava = useRef(bloqueada);
  useEffect(() => {
    if (estava.current && !bloqueada) { void refreshProfile(); void cache.invalidateQueries(); }
    estava.current = bloqueada;
  }, [bloqueada, refreshProfile, cache]);
}
