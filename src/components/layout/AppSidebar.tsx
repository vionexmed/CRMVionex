import { useState, type ElementType, type ReactElement, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import vionexSimbolo from "@/assets/vionex-simbolo.png";
import { COMANDO } from "@/components/atalhos/atalhos";
import { MenuNovo } from "@/components/criar/MenuNovo";
import { NotificationBell } from "@/components/crm/NotificationBell";
import { CircleHelp, PanelLeft, Search } from "@/components/icones";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { formatarNumero } from "@/lib/formato";
import { adiantarPagina } from "@/paginas";
import { cn } from "@/lib/utils";
import { MenuDaConta } from "./MenuDaConta";
import { ACCOUNT_ITEMS, LINK_DE_AJUDA, classeDoItemDaLateral, getActiveNavItem, getListaDaLateral } from "./navegacao";
import { useAtrasadasDaLateral, useNaoLidasDaLateral } from "./useContagensDaLateral";

type Selo = { valor: number | null | undefined; tom: "perigo" | "neutro"; rotulo: string };

/**
 * Contagem ao lado do item. `perigo` é o que está ATRASADO. Zero não desenha nada: um "0"
 * permanente ensina a ignorar o lugar onde o número aparece.
 */
function SeloDaLateral({ id, valor, tom, rotulo }: Selo & { id: string }) {
  if (!valor) return null;
  // O link tem `aria-label` (o nome da página), que encobre o conteúdo; o número chega
  // ao leitor de tela como DESCRIÇÃO do link, por `id`.
  return (
    <span id={id} className={cn("vx-lateral-aberta ml-auto shrink-0 text-xs font-semibold tabular-nums", tom === "perigo" ? "text-destructive" : "text-sidebar-muted")}>
      {valor > 99 ? "99+" : valor}<span className="sr-only"> {rotulo}{valor > 99 ? ` (${formatarNumero(valor)})` : ""}</span>
    </span>
  );
}

/**
 * Recolhida, o rótulo vira dica ao lado do ícone. A dica existe sempre e só não abre: tirá-la
 * da árvore refaria o link a cada abrir e fechar, e o rótulo apareceria de uma vez em vez de surgir.
 */
function ComDica({ recolhida, dica, children }: { recolhida: boolean; dica: string; children: ReactElement }) {
  const [aberta, setAberta] = useState(false);
  return <Tooltip open={recolhida && aberta} onOpenChange={setAberta}><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side="right" sideOffset={8}>{dica}</TooltipContent></Tooltip>;
}

function LinkDaLateral({ para, rotulo, Icone, selo, recolhida, noCelular, aoNavegar, atual }: {
  para: string; rotulo: string; Icone: ElementType; selo?: Selo; recolhida: boolean; noCelular: boolean; aoNavegar: () => void; atual: boolean;
}) {
  const idDoSelo = `selo-lateral-${para.replace(/\W+/g, "")}`;
  return (
    <ComDica recolhida={recolhida} dica={`${rotulo}${selo?.valor ? ` · ${selo.valor} ${selo.rotulo}` : ""}`}>
      <Link to={para} onClick={aoNavegar} onPointerEnter={() => adiantarPagina(para)} onFocus={() => adiantarPagina(para)} aria-label={rotulo}
        aria-describedby={selo?.valor ? idDoSelo : undefined} aria-current={atual ? "page" : undefined} className={classeDoItemDaLateral(atual)}>
        <Icone aria-hidden="true" filled={atual} className="h-5 w-5 shrink-0" />
        <span className="vx-lateral-aberta truncate">{rotulo}</span>
        {selo && <SeloDaLateral id={idDoSelo} {...selo} />}
        {/* Recolhida, o número vira um ponto: cabe no ícone e ainda avisa que há algo esperando. */}
        {!noCelular && selo?.valor ? <span aria-hidden="true" className={cn("vx-lateral-recolhida absolute left-[1.375rem] top-1 h-2 w-2 rounded-full ring-2 ring-sidebar", selo.tom === "perigo" ? "bg-alerta" : "bg-primary")} /> : null}
      </Link>
    </ComDica>
  );
}

/**
 * A empresa no topo e, à direita, o botão de recolher. Recolhida só cabe o símbolo: o mesmo
 * botão passa a cobri-lo e aparece sob o cursor ou no foco, no lugar dele.
 */
function Topo({ recolhida, aoAlternar }: { recolhida: boolean; aoAlternar: () => void }) {
  const { data: organizacao } = useOrganizacao();
  return (
    <div className="group relative flex h-10 shrink-0 items-center">
      <Link to="/dashboard" tabIndex={recolhida ? -1 : undefined} aria-label="Ir para o Início"
        className="flex h-10 min-w-0 flex-1 items-center gap-2.5 overflow-hidden rounded-md px-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-card shadow-card"><img src={vionexSimbolo} alt="" className="h-5 w-5" /></span>
        <span data-fiel="com-numeros" className="vx-lateral-aberta truncate pr-9 text-sm font-semibold text-sidebar-accent-foreground">{organizacao?.nome?.trim() || "Vionex"}</span>
      </Link>
      <ComDica recolhida={recolhida} dica={`Expandir menu (${COMANDO} B)`}>
        <button type="button" onClick={aoAlternar} aria-label="Alternar navegação lateral" aria-expanded={!recolhida} aria-keyshortcuts="Control+B Meta+B"
          className={cn("absolute flex h-8 w-8 items-center justify-center rounded-md text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring",
            recolhida ? "left-1 bg-sidebar-accent opacity-0 hover:opacity-100 focus-visible:opacity-100" : "right-0")}>
          <PanelLeft aria-hidden="true" className="h-5 w-5" />
        </button>
      </ComDica>
    </div>
  );
}

const Bloco = ({ children }: { children: ReactNode }) => <ul className="space-y-px">{children}</ul>;

/**
 * A navegação inteira do computador: não há barra superior, e a altura toda da janela é do
 * trabalho. De cima para baixo: a empresa, criar e buscar, as páginas, e o que é da pessoa.
 *
 * As páginas vão em blocos separados por espaço, sem título: "Comunicação" sobre um item só
 * gastava uma linha para dizer o que o item já dizia.
 *
 * ABRIR E RECOLHER: aberta e recolhida são o MESMO desenho, com as mesmas alturas. Só a
 * largura anima, e o que não cabe (rótulos, números) some e volta por opacidade
 * (`.vx-lateral-*`, no index.css). Os ícones não se mexem.
 */
export function AppSidebar({ onBuscar, onAtalhos }: { onBuscar?: () => void; onAtalhos?: () => void }) {
  const { state, isMobile, setOpenMobile, toggleSidebar } = useSidebar();
  const recolhida = !isMobile && state === "collapsed";
  const { pathname } = useLocation();
  const { isAdmin } = useAuth();
  const itemAtual = getActiveNavItem(pathname);
  const fecharGaveta = () => { if (isMobile) setOpenMobile(false); };
  const { data: atrasadas } = useAtrasadasDaLateral();
  const { data: naoLidas } = useNaoLidasDaLateral();
  const selos: Record<string, Selo> = {
    "/activities": { valor: atrasadas, tom: "perigo", rotulo: "atrasadas" },
    "/atendimento": { valor: naoLidas, tom: "neutro", rotulo: "não lidas" },
  };
  const comuns = { recolhida, noCelular: isMobile, aoNavegar: fecharGaveta };

  return (
    <Sidebar data-fiel>
      {isMobile ? (
        <SidebarHeader className="h-14 justify-center px-5 py-0">
          <img src={vionexLogo} alt="Vionex" className="h-7 w-auto self-start object-contain" />
        </SidebarHeader>
      ) : (
        <SidebarHeader className="gap-1 pb-3">
          <Topo recolhida={recolhida} aoAlternar={toggleSidebar} />
          <ComDica recolhida={recolhida} dica={`Buscar (${COMANDO} K)`}>
            <button type="button" onClick={onBuscar} aria-label="Buscar no CRM" aria-keyshortcuts="Control+K Meta+K"
              className={cn(classeDoItemDaLateral(false), "mt-1")}>
              <Search aria-hidden="true" className="h-5 w-5 shrink-0" />
              <span className="vx-lateral-aberta">Buscar</span>
              <kbd aria-hidden="true" className="vx-lateral-aberta ml-auto whitespace-nowrap font-sans text-xs text-sidebar-muted">{COMANDO} K</kbd>
            </button>
          </ComDica>
          <MenuNovo naLateral recolhida={recolhida} />
        </SidebarHeader>
      )}

      <SidebarContent className="px-2 pb-3 pt-0">
        <nav aria-label="Navegação principal" className="space-y-4">
          {getListaDaLateral(isAdmin).map((bloco) => (
            <Bloco key={bloco.id}>
              {bloco.itens.map(({ item, rotulo }) => (
                <li key={item.path}>
                  <LinkDaLateral para={item.path} rotulo={rotulo} Icone={item.icon} selo={selos[item.path]} atual={itemAtual?.path === item.path} {...comuns} />
                </li>
              ))}
            </Bloco>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className={cn("gap-px", isMobile && "border-t border-sidebar-border pb-[calc(0.5rem+env(safe-area-inset-bottom))]")}>
        {isMobile
          ? <a href={LINK_DE_AJUDA} className={classeDoItemDaLateral(false)}><CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0" />Ajuda</a>
          : <>
            <NotificationBell naLateral recolhida={recolhida} />
            {ACCOUNT_ITEMS.filter((item) => isAdmin || !item.adminOnly).map((item) => (
              <LinkDaLateral key={item.path} para={item.path} rotulo={item.label} Icone={item.icon} atual={itemAtual?.path === item.path} {...comuns} />
            ))}
          </>}
        <MenuDaConta aoNavegar={fecharGaveta} onAtalhos={isMobile ? undefined : onAtalhos} />
      </SidebarFooter>
    </Sidebar>
  );
}
