import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { PainelDoAgente } from "@/components/agente/PainelDoAgente";
import { ProvedorDoAgente } from "@/components/agente/ProvedorDoAgente";
import { teclaSolta, temSobreposicao } from "@/components/atalhos/atalhos";
import { useAtalhos } from "@/components/atalhos/useAtalhos";
import { PersonagemSozinho } from "@/components/erro/PersonagemSozinho";
import { ContextoDoLado } from "@/components/crm/lado";
import { ProvedorDeCriar } from "@/components/criar/ProvedorDeCriar";
import { AvisosDoOrcamento } from "@/components/orcamentos/AvisosDoOrcamento";
import { ProvedorDoTelefone } from "@/components/ligacao/ProvedorDoTelefone";
import { useRolagemGuardada } from "@/hooks/useRolagemGuardada";
import { adiantarPaginasDoDia, JANELAS } from "@/paginas";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AreaDaPagina, EsperaDaSessao } from "@/components/esqueletos/AreaDaPagina";
import { useAcesso, useAcessoAoVivo } from "@/hooks/queries/useAcesso";
import { AcessoSuspenso } from "./AcessoSuspenso";
import { VestirDaEmpresa } from "./Marca";
import { AppSidebar } from "./AppSidebar";
import { AppHeader } from "./AppHeader";
import { MobileBottomNav } from "./MobileBottomNav";
import { AreaNavigation } from "./CommunicationLayout";
import { getActiveSection } from "./navegacao";
import { lazyChunk } from "@/lib/lazy-chunk";
import { cn } from "@/lib/utils";
/**
 * Os dois pesam no PRIMEIRO acesso e quase nunca são usados nele: a busca só abre quando
 * chamada, os primeiros passos só rodam uma vez na vida da conta. `lazy` adia o
 * download até a primeira renderização de verdade.
 */
const CommandPalette = lazyChunk(JANELAS.Busca);
const JanelaDeAtalhos = lazyChunk(() =>
  import("@/components/atalhos/JanelaDeAtalhos").then((m) => ({ default: m.JanelaDeAtalhos })),
);
const OnboardingModal = lazyChunk(() =>
  import("@/components/onboarding/OnboardingModal").then((m) => ({ default: m.OnboardingModal })),
);
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";

/** Verdadeiro também durante a saída: desmontar no clique cortava a animação de fechar. */
function useAteSair(aberta: boolean) {
  const [saindo, setSaindo] = useState(false);
  useEffect(() => {
    if (!aberta) return;
    setSaindo(true);
    return () => { window.setTimeout(() => setSaindo(false), 200); };
  }, [aberta]);
  return aberta || saindo;
}

export function AppLayout() {
  const [lado, setLado] = useState<HTMLElement | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const buscaNaTela = useAteSair(searchOpen);
  const isMobile = useIsMobile();
  const onOpenSearch = useCallback(() => setSearchOpen(true), []);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try { return localStorage.getItem("vx-sidebar-open") !== "0"; }
    catch { return true; }
  });
  const onSidebarOpenChange = useCallback((open: boolean) => {
    setSidebarOpen(open);
    try { localStorage.setItem("vx-sidebar-open", open ? "1" : "0"); }
    catch { /* A preferência não é requisito para navegar. */ }
  }, []);
  const { pathname, search } = useLocation();
  const activeSection = getActiveSection(pathname);
  const communication = activeSection === "comunicacao";
  // Estas ocupam a altura exata: cada coluna rola por dentro.
  const alturaExata = communication || pathname === "/agente";
  // No celular a conversa aberta toma a tela toda, com a própria barra e o próprio
  // voltar: duas barras em cima e uma embaixo deixavam meia tela para ler.
  const parametros = new URLSearchParams(search);
  const telaCheia = isMobile && ((pathname === "/atendimento" && parametros.has("thread")) || (pathname === "/inbox" && parametros.has("mensagem")));
  const { user, profile, loading, isAdmin, profileStatus, profileError, refreshProfile } = useAuth();
  const acesso = useAcesso();
  useAcessoAoVivo();
  const navigate = useNavigate();
  const profileErrorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (profileStatus === "error" || profileStatus === "missing") profileErrorRef.current?.focus();
  }, [profileStatus]);

  useRolagemGuardada();
  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  const abrirAtalhos = useCallback(() => setAtalhosAbertos(true), []);
  const dentro = !!user && !!profile && !acesso.bloqueada;
  useAtalhos({ ligado: dentro, onAjuda: abrirAtalhos });
  useEffect(() => (dentro ? adiantarPaginasDoDia() : undefined), [dentro]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !e.isComposing) {
        e.preventDefault();
        onOpenSearch();
      } else if (e.key === "/" && teclaSolta(e) && !temSobreposicao()) {
        e.preventDefault();
        onOpenSearch();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onOpenSearch]);

  if (loading || (!profile && profileStatus === "loading")) {
    return <EsperaDaSessao />;
  }

  if (!user) return null;

  // Perfil ausente significa que o trigger que cria o perfil falhou. Antes o
  // app "consertava" inserindo um perfil sem organização, o que jogava a pessoa
  // no wizard de empresa. Melhor parar e mostrar o que houve.
  if (!profile) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-6">
        <div ref={profileErrorRef} tabIndex={-1} role="alert" className="max-w-sm space-y-2 text-center outline-none">
          <PersonagemSozinho />
          <p className="font-heading text-base font-semibold">Não deu para carregar seu perfil</p>
          <p className="text-sm text-muted-foreground">
            {profileStatus === "missing"
              ? "Não achamos o seu cadastro. Tente de novo e, se continuar assim, fale com quem convidou você."
              : profileError || "Confira a internet e tente de novo."}
          </p>
          <Button onClick={() => void refreshProfile()}>Tentar novamente</Button>
        </div>
      </div>
    );
  }

  if (acesso.bloqueada) return <AcessoSuspenso recado={acesso.recado} />;

  return (
    <>
    <VestirDaEmpresa />
    <AvisosDoOrcamento />
    <SidebarProvider data-casca open={sidebarOpen} onOpenChange={onSidebarOpenChange}>
    <ProvedorDoTelefone>
    <ProvedorDeCriar>
    <ProvedorDoAgente>
      {/*
        A CASCA É FIXA; quem rola é o CONTEÚDO.

        `SidebarProvider` tem a altura da janela e não rola. A lateral é o fundo da casca, e o
        conteúdo é uma folha solta sobre ele, com a altura toda da janela: não há barra em cima.
        `min-h-0` no meio não é decorativo: filho de flex nasce com `min-height: auto`, e
        sem isso o `<main>` cresce com o conteúdo em vez de rolar.
      */}
      {isMobile && !telaCheia && <AppHeader onOpenSearch={onOpenSearch} />}
      <div className="flex min-h-0 flex-1">
        <AppSidebar onBuscar={onOpenSearch} onAtalhos={abrirAtalhos} />
        <div className="vx-folha relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
          {/* A lateral lista TODAS as páginas. A faixa de abas só serve no celular, onde
              ela vive escondida na gaveta. */}
          {activeSection && !communication && isMobile && <AreaNavigation sectionId={activeSection} />}
          <AreaDaPagina className={cn(
            alturaExata ? cn("flex flex-col overflow-hidden p-0 md:pb-0", telaCheia ? "pb-[env(safe-area-inset-bottom)]" : "pb-[calc(3.5rem+env(safe-area-inset-bottom))]") : "overflow-y-auto p-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:px-8 md:py-6 md:pb-8")}>
            <ContextoDoLado.Provider value={lado}><Outlet /></ContextoDoLado.Provider>
          </AreaDaPagina>
        </div>
        {/* A ficha aberta se encaixa aqui, ao lado da folha, e não dentro dela. */}
        <div ref={setLado} className="contents" />
        <PainelDoAgente />
      </div>
      {isMobile && !telaCheia && <MobileBottomNav />}
      {/* Sem `fallback` visível: são sobreposições, e um esqueleto piscando no
          canto da tela seria pior que o atraso de alguns milissegundos. */}
      <Suspense fallback={null}>
        {/* Só monta depois de aberto: assim o cmdk nem é baixado antes da primeira busca. */}
        {buscaNaTela && <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />}
        {atalhosAbertos && <JanelaDeAtalhos aberta onFechar={() => setAtalhosAbertos(false)} isAdmin={isAdmin} />}
        {/* Configuração de empresa é do dono. Funcionário herda e nunca configura. */}
        {isAdmin && <OnboardingModal />}
      </Suspense>
    </ProvedorDoAgente>
    </ProvedorDeCriar>
    </ProvedorDoTelefone>
    </SidebarProvider>
    </>
  );
}
