import { useSyncExternalStore } from "react";

const LARGURA_DO_CELULAR = 768;

const assinar = (avisar: () => void) => {
  const mql = window.matchMedia(`(max-width: ${LARGURA_DO_CELULAR - 1}px)`);
  mql.addEventListener("change", avisar);
  return () => mql.removeEventListener("change", avisar);
};
const ehCelular = () => window.innerWidth < LARGURA_DO_CELULAR;

/** Certo já na primeira montagem: por efeito, a tela nascia no formato do computador e trocava em seguida. */
export function useIsMobile() {
  return useSyncExternalStore(assinar, ehCelular, () => false);
}
