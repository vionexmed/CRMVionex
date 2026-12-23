import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import { temSobreposicao } from "@/components/atalhos/atalhos";
import { chaveDaFoto, estaEmDia, fotografar, guardarFoto, lerFoto, type Foto } from "@/lib/foto-da-tela";
import { cn } from "@/lib/utils";
import { Ensaio, type Lugar } from "./Ensaio";
import { FotoDaTela } from "./FotoDaTela";
import { EsqueletoPadrao } from "./padrao";
import { anotarQuantidades } from "./quantidades";

/** Uma página que não termina de carregar aparece assim mesmo, com a espera de cada parte à vista. */
const LIMITE_MS = 4000;
const CALMARIA_MS = 1200;
const ENTRE_FOTOS_MS = 20_000;

type Espera = Lugar & { chave: string; foto: Foto | null; ensaiar: boolean; x: number; y: number };

/**
 * O lugar da página. Enquanto há `.vx-esqueleto` dentro dela (o arquivo da rota ou os dados ainda
 * vêm), quem se vê é a foto da última visita, e a página se monta por baixo, transparente: os
 * botões já estão no lugar e já respondem. Quando a última espera some, ela aparece inteira, de
 * uma vez, sem cada cartão chegar numa hora. Depois disso, a tela em repouso é fotografada.
 * Sem foto que sirva (primeira visita, versão nova, janela de outro tamanho), ela sai do `Ensaio`.
 */
export function AreaDaPagina({ className, children }: { className?: string; children: ReactNode }) {
  const { pathname, search } = useLocation();
  const chave = chaveDaFoto(pathname, search);
  const consultas = useQueryClient();
  const main = useRef<HTMLElement>(null);
  const [espera, setEspera] = useState<Espera | null>(null);

  useLayoutEffect(() => {
    const el = main.current;
    if (!el) return;
    const inicio = Date.now();
    let esperando = false;
    let quadro = 0;
    let calmaria = 0;
    let ultimaFoto = 0;

    const ocupada = () => (el.querySelector("[data-espera-da-rota]") ? true : Date.now() - inicio < LIMITE_MS && !!el.querySelector(".vx-esqueleto"));
    const agendarFoto = () => {
      window.clearTimeout(calmaria);
      calmaria = window.setTimeout(() => {
        const casca = el.closest<HTMLElement>("[data-casca]");
        if (!casca || el.scrollTop > 0 || el.querySelector(".vx-esqueleto") || temSobreposicao() || document.hidden) return;
        // O nome da empresa ou um número ainda a caminho sairia errado na foto.
        if (consultas.isFetching() > 0) return agendarFoto();
        ultimaFoto = Date.now();
        // Uma foto que falha só deixa a próxima espera com o desenho padrão.
        try { guardarFoto(chave, fotografar(casca)); anotarQuantidades(consultas); } catch (e) { console.warn("Foto da tela não tirada", e); }
      }, Math.max(CALMARIA_MS, ultimaFoto + ENTRE_FOTOS_MS - Date.now()));
    };
    const conferir = () => {
      quadro = 0;
      if (!esperando) return agendarFoto();
      if (ocupada()) return;
      // Um quadro de folga: uma consulta que depende da outra abre a próxima espera logo em seguida.
      quadro = requestAnimationFrame(() => {
        quadro = 0;
        if (ocupada()) return;
        esperando = false;
        setEspera(null);
        agendarFoto();
      });
    };
    const mudou = () => { if (!quadro) quadro = requestAnimationFrame(conferir); };

    if (ocupada()) {
      esperando = true;
      const foto = lerFoto(chave);
      const r = el.getBoundingClientRect();
      // Com `action` a página abre uma janela ao montar, e o ensaio abriria outra.
      const ensaiar = !estaEmDia(foto) && !new URLSearchParams(window.location.search).has("action");
      setEspera({ chave, foto, ensaiar, x: r.left, y: r.top, topo: el.offsetTop, esquerda: el.offsetLeft, largura: r.width, altura: r.height });
    } else {
      setEspera(null);
      agendarFoto();
    }
    const arvore = new MutationObserver(mudou);
    arvore.observe(el, { childList: true, subtree: true });
    const tamanho = new ResizeObserver(() => { ultimaFoto = 0; mudou(); });
    tamanho.observe(el);
    const limite = window.setTimeout(mudou, LIMITE_MS + 50);
    return () => {
      arvore.disconnect();
      tamanho.disconnect();
      cancelAnimationFrame(quadro);
      window.clearTimeout(calmaria);
      window.clearTimeout(limite);
    };
  }, [chave, consultas]);

  const escondida = espera?.chave === chave;
  return (
    <>
      <main ref={main} data-rolagem="pagina" aria-busy={escondida || undefined} className={cn("vx-page min-h-0 min-w-0 flex-1", className, escondida && "vx-montando")}>{children}</main>
      {escondida && espera.ensaiar && (
        <Ensaio key={chave} className={className} lugar={espera} aoFotografar={(foto) => setEspera((e) => (e?.chave === chave ? { ...e, ensaiar: false, foto: foto ?? e.foto } : e))}>{children}</Ensaio>
      )}
      {escondida && (
        <div aria-hidden="true" data-fora-da-foto className="pointer-events-none absolute overflow-hidden" style={{ top: espera.topo, left: espera.esquerda, width: espera.largura, height: espera.altura }}>
          {espera.foto ? <FotoDaTela foto={espera.foto} x={espera.x} y={espera.y} /> : <div className={cn("vx-se-demorar h-full", className, "overflow-hidden")}><EsqueletoPadrao pathname={pathname} busca={search} /></div>}
        </div>
      )}
    </>
  );
}

/** A janela inteira enquanto a sessão é conferida: lateral e página, como na última visita. */
export function EsperaDaSessao() {
  const { pathname, search } = useLocation();
  const [foto] = useState(() => lerFoto(chaveDaFoto(pathname, search)));
  return (
    <div role="status" aria-label="Carregando" className="relative h-dvh overflow-hidden bg-sidebar">
      {foto ? <div aria-hidden="true"><FotoDaTela foto={foto} /></div> : (
        <div aria-hidden="true" className="flex h-full">
          <div className="w-[var(--sidebar-width,15rem)] shrink-0 max-md:hidden" />
          <div className="vx-folha min-w-0 flex-1 overflow-hidden bg-background p-4 md:px-8 md:py-6"><EsqueletoPadrao pathname={pathname} busca={search} /></div>
        </div>
      )}
    </div>
  );
}
