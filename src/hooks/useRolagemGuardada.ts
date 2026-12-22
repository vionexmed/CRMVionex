import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/**
 * Voltar para uma lista devolve a pessoa à MESMA linha em que ela estava.
 *
 * O navegador só faz isso com a rolagem da página, e aqui quem rola é o `<main>` ou uma
 * área dentro dele (tabela, coluna do quadro). Cada área que rola leva `data-rolagem` com um
 * nome; a posição fica guardada por entrada do histórico. Página nova começa do topo.
 */
type Posicoes = Record<string, [topo: number, esquerda: number]>;
const guardadas = new Map<string, Posicoes>();

/** Quanto esperar a lista chegar: o conteúdo pode vir do cache ou do banco. */
const LIMITE_MS = 2000;

export function useRolagemGuardada() {
  const { key, pathname } = useLocation();
  const tipo = useNavigationType();
  const chave = useRef(key);
  const rota = useRef(pathname);

  useEffect(() => {
    const aoRolar = (e: Event) => {
      const area = e.target;
      if (!(area instanceof HTMLElement) || !area.dataset.rolagem) return;
      const posicoes = guardadas.get(chave.current) ?? {};
      posicoes[area.dataset.rolagem] = [area.scrollTop, area.scrollLeft];
      guardadas.set(chave.current, posicoes);
    };
    // `scroll` não borbulha: só a captura alcança as áreas de dentro.
    document.addEventListener("scroll", aoRolar, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", aoRolar, { capture: true });
  }, []);

  useLayoutEffect(() => {
    if (chave.current === key) return;
    const mesmaTela = rota.current === pathname;
    // Abrir uma ficha ou filtrar troca a entrada do histórico, não a tela: a posição vai junto.
    if (mesmaTela && !guardadas.has(key)) guardadas.set(key, { ...guardadas.get(chave.current) });
    chave.current = key;
    rota.current = pathname;
    if (mesmaTela) return;

    if (tipo !== "POP") {
      const main = document.querySelector('main[data-rolagem="pagina"]');
      if (main) main.scrollTop = 0;
      return;
    }
    const faltam = { ...guardadas.get(key) };
    const fim = Date.now() + LIMITE_MS;
    let quadro = 0;
    const parar = () => cancelAnimationFrame(quadro);
    const tentar = () => {
      for (const [nome, [topo, esquerda]] of Object.entries(faltam)) {
        const area = document.querySelector<HTMLElement>(`[data-rolagem=${JSON.stringify(nome)}]`);
        if (!area) continue;
        const cabe = area.scrollHeight - area.clientHeight >= topo - 1 && area.scrollWidth - area.clientWidth >= esquerda - 1;
        // Vai até onde dá mesmo sem caber: a coluna do quadro só desenha o resto quando a rolagem chega perto do fim.
        area.scrollTop = topo;
        area.scrollLeft = esquerda;
        if (!cabe) continue;
        delete faltam[nome];
      }
      if (Object.keys(faltam).length > 0 && Date.now() < fim) quadro = requestAnimationFrame(tentar);
    };
    tentar();
    // Quem já começou a rolar manda: não puxar a tela de volta.
    window.addEventListener("wheel", parar, { once: true, passive: true });
    window.addEventListener("touchmove", parar, { once: true, passive: true });
    window.addEventListener("keydown", parar, { once: true });
    return () => {
      parar();
      window.removeEventListener("wheel", parar);
      window.removeEventListener("touchmove", parar);
      window.removeEventListener("keydown", parar);
    };
  }, [key, pathname, tipo]);
}
