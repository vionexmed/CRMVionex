import { useEffect, useRef } from "react";
import { useEnsaiando } from "@/components/esqueletos/ensaiando";
import { supabase } from "@/integrations/supabase/client";

/** Quanto esperar por mais mudanças antes de reler. */
export const ESPERA_MS = 1200;
/** Numa rajada sem pausa (importação), relê ao menos a cada tanto. */
export const TETO_MS = 6000;

/**
 * Avisa quando ALGUÉM mudou uma tabela da organização, uma vez por rajada.
 *
 * O Supabase manda um evento por LINHA. Importar 900 contatos cria 900 negócios: relendo a
 * cada evento, o Pipeline baixava e redesenhava o funil inteiro centenas de vezes seguidas, e
 * a aba parava de responder em todos os computadores da equipe que estivessem com a tela aberta.
 * Aba em segundo plano não relê: junta tudo e relê uma vez, quando a pessoa volta.
 */
export function useAoVivo(tabela: "deals" | "contacts" | "companies", orgId: string | null | undefined, aoMudar: () => void) {
  const chamar = useRef(aoMudar);
  chamar.current = aoMudar;
  const ensaiando = useEnsaiando();

  useEffect(() => {
    if (!orgId || ensaiando) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    let desde = 0;
    const reler = () => {
      clearTimeout(espera);
      if (document.hidden) return;
      desde = 0;
      chamar.current();
    };
    const mudou = () => {
      const agora = Date.now();
      desde ||= agora;
      clearTimeout(espera);
      espera = setTimeout(reler, Math.max(0, Math.min(ESPERA_MS, desde + TETO_MS - agora)));
    };
    const aoVoltar = () => { if (!document.hidden && desde) reler(); };
    document.addEventListener("visibilitychange", aoVoltar);
    const canal = supabase
      .channel(`${tabela}:${orgId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: `org_id=eq.${orgId}` }, mudou)
      .subscribe();
    return () => {
      clearTimeout(espera);
      document.removeEventListener("visibilitychange", aoVoltar);
      void supabase.removeChannel(canal);
    };
  }, [tabela, orgId, ensaiando]);
}
