import { useCallback, useEffect, useRef, useState, type ElementType, type KeyboardEvent } from "react";
import { atalhosDeUmaTecla } from "@/components/atalhos/atalhos";
import { useCriar } from "@/components/criar/criar";
import { Briefcase, Building2, Clock, UserPlus } from "@/components/icones";
import { useLocation, useNavigate } from "react-router-dom";
import { mensagemErro } from "@/lib/erro-supabase";
import type { SearchResult } from "@/lib/api/global-search";
import { CATEGORIAS_DA_BUSCA, useBuscaGlobal } from "./useBuscaGlobal";
import { getListaDaLateral } from "./navegacao";

/** Evento que a casca dispara no ⌘K / Ctrl+K quando a barra superior está visível. */
export const EVENTO_ABRIR_BUSCA = "vx:abrir-busca";
export const ID_DA_LISTA_DE_BUSCA = "busca-lista";
const MAX_POR_GRUPO = 5;

export type OpcaoDaBusca = {
  id: string; titulo: string; apoio?: string; tipo: string;
  icone?: ElementType; forma?: "pessoa" | "empresa"; destacar?: boolean;
  aoEscolher: () => void;
};
export type SecaoDaBusca = { id: string; rotulo: string; opcoes: OpcaoDaBusca[]; carregando?: boolean; erro?: string };

const campoEditavel = (alvo: EventTarget | null) => alvo instanceof HTMLElement
  && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));

/**
 * Estado do campo de busca da barra superior: o termo, as seções do painel e a
 * navegação por teclado (↑/↓/Enter/Esc).
 *
 * O campo está sempre na tela; o painel abre com o foco e fecha quando ele sai. O
 * termo sobrevive a clicar fora (quem volta ao campo reencontra o resultado) e some
 * ao escolher um registro ou trocar de página.
 */
export function useCampoDeBusca() {
  const navigate = useNavigate();
  const criar = useCriar();
  const { pathname } = useLocation();
  const [aberta, setAberta] = useState(false);
  const [termo, setTermo] = useState("");
  const [ativo, setAtivo] = useState(0);
  const campoRef = useRef<HTMLInputElement>(null);
  /** Quem tinha o foco antes do atalho: Esc devolve a pessoa para onde ela estava. */
  const antesDaBusca = useRef<HTMLElement | null>(null);

  const busca = useBuscaGlobal(termo, { aberta, atrasoMs: 250 });
  const { term, query, paginasEncontradas, recentes, registrosRecentes, lembrar, limparHistorico, isAdmin } = busca;

  const abrir = useCallback(() => setAberta(true), []);
  const fechar = useCallback(() => setAberta(false), []);
  const limpar = useCallback(() => { setTermo(""); setAberta(false); campoRef.current?.blur(); }, []);

  // Trocar de página fecha e limpa (o resultado escolhido já navegou).
  const rotaAnterior = useRef(pathname);
  useEffect(() => {
    if (rotaAnterior.current !== pathname) limpar();
    rotaAnterior.current = pathname;
  }, [pathname, limpar]);
  // Atalhos: o evento da casca (⌘K) e "/" quando nenhum campo tem foco.
  useEffect(() => {
    const focar = () => {
      const atual = document.activeElement;
      if (atual instanceof HTMLElement && atual !== campoRef.current) antesDaBusca.current = atual;
      campoRef.current?.focus();
      campoRef.current?.select();
      setAberta(true);
    };
    const aoTecla = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || !atalhosDeUmaTecla() || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || campoEditavel(e.target)) return;
      e.preventDefault(); focar();
    };
    window.addEventListener(EVENTO_ABRIR_BUSCA, focar);
    document.addEventListener("keydown", aoTecla);
    return () => { window.removeEventListener(EVENTO_ABRIR_BUSCA, focar); document.removeEventListener("keydown", aoTecla); };
  }, []);

  const escolher = useCallback((href: string, registro?: Pick<SearchResult, "id" | "kind" | "title" | "subtitle" | "href">) => {
    lembrar(registro);
    limpar();
    navigate(href);
  }, [lembrar, navigate, limpar]);

  const opcaoDeRegistro = (r: Pick<SearchResult, "id" | "kind" | "title" | "subtitle" | "href">, prefixo: string): OpcaoDaBusca => ({
    id: `${prefixo}-${r.kind}-${r.id}`, titulo: r.title, apoio: r.subtitle,
    tipo: r.kind === "contact" ? "Contato" : r.kind === "company" ? "Empresa" : "Negócio",
    forma: r.kind === "company" ? "empresa" : "pessoa", destacar: prefixo === "res",
    aoEscolher: () => escolher(r.href, r),
  });
  const opcaoDePagina = (p: { label: string; path: string; icon: ElementType }, prefixo: string): OpcaoDaBusca => ({
    id: `${prefixo}-${p.path.replace(/\W+/g, "-")}`, titulo: p.label, tipo: "Página", icone: p.icon, destacar: prefixo === "pag",
    aoEscolher: () => escolher(p.path),
  });

  // ── Seções do painel ────────────────────────────────────────────────────
  const secoes: SecaoDaBusca[] = [];
  let dica: string | undefined;
  let semResultado = false;
  const falhas: string[] = [];
  if (term.length === 0) {
    const recentesOpcoes: OpcaoDaBusca[] = [
      ...registrosRecentes.map((r) => opcaoDeRegistro(r, "rec")),
      ...recentes.map((t): OpcaoDaBusca => ({ id: `ter-${t}`, titulo: t, tipo: "Busca", icone: Clock, aoEscolher: () => setTermo(t) })),
    ];
    if (recentesOpcoes.length) secoes.push({ id: "recentes", rotulo: "Recentes", opcoes: recentesOpcoes });
    const atalhos = getListaDaLateral(isAdmin).flatMap((g) => g.itens).map((i) => opcaoDePagina({ label: i.rotulo, path: i.item.path, icon: i.item.icon }, "ir"));
    secoes.push({ id: "ir-para", rotulo: "Ir para", opcoes: atalhos });
  } else {
    const paginas = paginasEncontradas.slice(0, MAX_POR_GRUPO).map((p) => opcaoDePagina(p, "pag"));
    if (paginas.length) secoes.push({ id: "paginas", rotulo: "Páginas", opcoes: paginas });
    if (term.length < 2) dica = "Digite pelo menos 2 letras para buscar contatos, empresas e negócios.";
    else if (query.data) {
      for (const cat of CATEGORIAS_DA_BUSCA) {
        const erro = query.data.errors?.[cat.key];
        const lista = query.data[cat.key];
        if (erro) { falhas.push(`${cat.label}: ${erro}`); secoes.push({ id: cat.key, rotulo: cat.label, opcoes: [], erro: `Não foi possível buscar ${cat.label.toLocaleLowerCase("pt-BR")}.` }); continue; }
        if (!lista.length) continue;
        const opcoes = lista.slice(0, MAX_POR_GRUPO).map((r) => opcaoDeRegistro(r, "res"));
        if (lista.length >= MAX_POR_GRUPO) opcoes.push({
          id: `todos-${cat.key}`, titulo: `Ver todos em ${cat.label.toLocaleLowerCase("pt-BR")}`, tipo: "", icone: cat.icon,
          aoEscolher: () => escolher(`${cat.todos}?q=${encodeURIComponent(term)}`),
        });
        secoes.push({ id: cat.key, rotulo: cat.label, opcoes });
      }
    } else if (query.isSearching) {
      for (const cat of CATEGORIAS_DA_BUSCA) secoes.push({ id: cat.key, rotulo: cat.label, opcoes: [], carregando: true });
    }
    if (query.error) falhas.push(mensagemErro(query.error));
    semResultado = term.length >= 2 && !query.isSearching && !query.error && !secoes.some((s) => s.opcoes.length || s.erro);
    // Quem procurou e não achou quer cadastrar, com o nome que já digitou. Só depois da
    // resposta: enquanto busca, o Enter abriria o cadastro de quem já existe.
    if (term.length >= 2 && !query.isSearching) {
      const opcao = (id: string, titulo: string, icone: ElementType, pedido: Parameters<typeof criar>[0]): OpcaoDaBusca =>
        ({ id: `criar-${id}`, titulo: `${titulo} “${term}”`, tipo: "", icone, aoEscolher: () => { limpar(); criar(pedido); } });
      secoes.push({ id: "criar", rotulo: "Criar", opcoes: [
        opcao("contato", "Novo contato", UserPlus, { tipo: "contato", nome: term }),
        opcao("empresa", "Nova empresa", Building2, { tipo: "empresa", nome: term }),
        opcao("negocio", "Novo negócio", Briefcase, { tipo: "negocio", titulo: term }),
      ] });
    }
  }
  const opcoes = secoes.flatMap((s) => s.opcoes);
  const assinatura = opcoes.map((o) => o.id).join("|");
  useEffect(() => { setAtivo(0); }, [assinatura]);
  const ativoId = aberta && opcoes[ativo] ? `busca-op-${opcoes[ativo].id}` : undefined;
  const total = opcoes.filter((o) => o.tipo).length;
  const anuncio = term.length >= 2
    ? query.isSearching && !query.data ? "Buscando…"
      : semResultado ? `Nenhum resultado para ${term}` : `${total} ${total === 1 ? "resultado" : "resultados"}`
    : "";

  const aoTeclar = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberta) { abrir(); return; }
      if (!opcoes.length) return;
      setAtivo((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + opcoes.length) % opcoes.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (aberta) opcoes[ativo]?.aoEscolher(); else abrir();
    } else if (e.key === "Escape") {
      e.preventDefault(); e.stopPropagation();
      if (termo) { setTermo(""); return; }
      limpar();
      if (antesDaBusca.current?.isConnected) antesDaBusca.current.focus();
      antesDaBusca.current = null;
    }
  };

  return {
    aberta, termo, setTermo, abrir, fechar, ativo, setAtivo, ativoId, aoTeclar,
    campoRef, secoes, dica, semResultado, falhas, anuncio, term,
    temHistorico: recentes.length + registrosRecentes.length > 0, limparHistorico,
    tentarDeNovo: (): void => { void query.refetch(); },
  };
}
export type CampoDeBusca = ReturnType<typeof useCampoDeBusca>;
