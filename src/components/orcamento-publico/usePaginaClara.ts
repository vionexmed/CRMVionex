import { useLayoutEffect } from "react";
import { tokensDaCor } from "@/lib/cores-de-destaque";

/**
 * Quem abre é o cliente da empresa: a página é sempre clara e na cor DELA, também nas janelas, que
 * são desenhadas direto no `body`. Ao sair, tudo volta como estava.
 */
export function usePaginaClara(cor: string | undefined) {
  useLayoutEffect(() => {
    const raiz = document.documentElement, corpo = document.body;
    const eraEscuro = raiz.classList.contains("dark");
    raiz.classList.remove("dark");
    corpo.classList.add("vx-claro");
    return () => { corpo.classList.remove("vx-claro"); if (eraEscuro) raiz.classList.add("dark"); };
  }, []);
  useLayoutEffect(() => {
    if (!cor) return;
    const tokens = Object.entries(tokensDaCor(cor));
    for (const [t, v] of tokens) document.body.style.setProperty(t, v);
    return () => { for (const [t] of tokens) document.body.style.removeProperty(t); };
  }, [cor]);
}
