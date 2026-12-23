import { startTransition, useEffect, useRef, useState, type RefObject } from "react";

/**
 * Uma lista longa desenha só o começo e acrescenta mais conforme a pessoa rola.
 *
 * Tudo de uma vez travava a tela: com 900 negócios o Safari parava por mais de um segundo ao
 * entrar no Pipeline, e voltar para Contatos segurava o clique até a última linha estar pronta.
 * O elemento de `fim` vai logo depois do último item, dentro da área com `data-rolagem`.
 */
export function useAosPoucos<T extends HTMLElement = HTMLDivElement>(total: number, porVez: number): { quantos: number; fim: RefObject<T>; falta: boolean } {
  const [quantos, setQuantos] = useState(porVez);
  const fim = useRef<T>(null);
  const falta = total > quantos;
  useEffect(() => {
    const alvo = fim.current;
    if (!falta || !alvo) return;
    // 600px antes do fim: quem rola não vê a lista acabar e recomeçar.
    const vigia = new IntersectionObserver((e) => {
      if (e.some((x) => x.isIntersecting)) startTransition(() => setQuantos((n) => n + porVez));
    }, { root: alvo.closest("[data-rolagem]"), rootMargin: "600px 0px" });
    vigia.observe(alvo);
    return () => vigia.disconnect();
    // `quantos` refaz a vigia: numa área alta, o fim pode continuar à vista depois de crescer.
  }, [falta, quantos, porVez]);
  return { quantos, fim, falta };
}
