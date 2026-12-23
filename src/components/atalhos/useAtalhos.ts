import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { comLicenca } from "@/lib/ficha-aberta";
import { EVENTO_ABRIR_AGENTE, EVENTO_ABRIR_NOVO, LETRA_DA_PAGINA, teclaSolta, temSobreposicao } from "./atalhos";

/** Quanto tempo o G espera pela segunda letra. */
const ESPERA = 1200;

/**
 * N abre o "Novo", I o agente, G e uma letra vão para a página, ? mostra a lista. A busca (Ctrl K e /) e
 * a lateral (Ctrl B) moram junto do que abrem.
 */
export function useAtalhos({ ligado, onAjuda }: { ligado: boolean; onAjuda: () => void }) {
  const navigate = useNavigate();
  const ajuda = useRef(onAjuda);
  ajuda.current = onAjuda;

  useEffect(() => {
    if (!ligado) return;
    let depoisDoG = 0;
    const aoTeclar = (e: KeyboardEvent) => {
      if (!teclaSolta(e) || temSobreposicao()) { depoisDoG = 0; return; }
      const tecla = e.key.toLowerCase();
      if (Date.now() < depoisDoG) {
        depoisDoG = 0;
        const pagina = Object.entries(LETRA_DA_PAGINA).find(([, letra]) => letra === tecla)?.[0];
        if (pagina) { e.preventDefault(); comLicenca(() => navigate(pagina)); }
        return;
      }
      if (tecla === "g") depoisDoG = Date.now() + ESPERA;
      else if (tecla === "n") { e.preventDefault(); window.dispatchEvent(new Event(EVENTO_ABRIR_NOVO)); }
      else if (tecla === "i") { e.preventDefault(); window.dispatchEvent(new Event(EVENTO_ABRIR_AGENTE)); }
      else if (e.key === "?") { e.preventDefault(); ajuda.current(); }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [ligado, navigate]);
}
