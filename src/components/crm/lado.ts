import { createContext, useContext, useEffect, useRef, useState } from "react";

/** Onde a ficha se encaixa: irmão da folha de conteúdo, preenchido pela casca. */
export const ContextoDoLado = createContext<HTMLElement | null>(null);

/** Abaixo disto a lista ficaria espremida, e a ficha abre por cima. O mesmo corte está no CSS. */
const CABE = "(min-width: 1280px)";

function useMedia(consulta: string) {
  const [vale, setVale] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const mudou = () => setVale(m.matches);
    mudou();
    m.addEventListener("change", mudou);
    return () => m.removeEventListener("change", mudou);
  }, [consulta]);
  return vale;
}

/** A lista divide a tela com a ficha, o agente ou os dois, e só cabem as colunas principais. */
export function useListaEstreita(aoLado: number) {
  const comUm = useMedia(`${CABE} and (max-width: 1799px)`), comDois = useMedia(`${CABE} and (max-width: 2239px)`);
  return aoLado > 1 ? comDois : aoLado > 0 && comUm;
}

/**
 * O lugar da ficha, ou nulo para abrir por cima. Decide ao ABRIR e não muda mais: trocar de
 * um jeito para o outro remonta a ficha e perderia o que se digita nela.
 */
export function useLugarAoLado(aberta: boolean): HTMLElement | null {
  const lado = useContext(ContextoDoLado);
  const cabe = useMedia(CABE);
  const estava = useRef(false);
  const lugar = useRef<HTMLElement | null>(null);
  if (aberta && !estava.current) lugar.current = cabe ? lado : null;
  estava.current = aberta;
  return lugar.current;
}
