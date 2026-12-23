import { useCallback, useRef, useState } from "react";

const PASSOS = 60;
type Historico<T> = { passado: T[]; atual: T; futuro: T[] };

/**
 * O valor em edição, com desfazer e refazer. Mudanças seguidas com a mesma `chave` (digitar num
 * campo) viram um passo só: desfazer letra por letra não ajuda ninguém.
 */
export function useHistorico<T>(inicial: () => T) {
  const [h, setH] = useState<Historico<T>>(() => ({ passado: [], atual: inicial(), futuro: [] }));
  const ultima = useRef({ chave: "", em: 0 });
  const mudar = useCallback((fn: (v: T) => T, chave = "") => {
    const agora = Date.now();
    const junta = chave !== "" && ultima.current.chave === chave && agora - ultima.current.em < 1_500;
    ultima.current = { chave, em: agora };
    setH((x) => {
      const atual = fn(x.atual);
      if (atual === x.atual) return x;
      return { atual, futuro: [], passado: junta ? x.passado : [...x.passado.slice(1 - PASSOS), x.atual] };
    });
  }, []);
  const desfazer = useCallback(() => { ultima.current.chave = ""; setH((x) => (x.passado.length ? { passado: x.passado.slice(0, -1), atual: x.passado[x.passado.length - 1], futuro: [x.atual, ...x.futuro] } : x)); }, []);
  const refazer = useCallback(() => { ultima.current.chave = ""; setH((x) => (x.futuro.length ? { passado: [...x.passado, x.atual], atual: x.futuro[0], futuro: x.futuro.slice(1) } : x)); }, []);
  return { valor: h.atual, mudar, desfazer, refazer, podeDesfazer: h.passado.length > 0, podeRefazer: h.futuro.length > 0 };
}
