import { useState, type ReactElement } from "react";
import { Link, useLocation } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import { ChevronsLeft, CircleHelp } from "@/components/icones";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { formatarNumero } from "@/lib/formato";
import { adiantarPagina } from "@/paginas";
import { cn } from "@/lib/utils";
import { MenuDaConta } from "./MenuDaConta";
import { LINK_DE_AJUDA, classeDoItemDaLateral, getActiveNavItem, getListaDaLateral } from "./navegacao";
import { useAtrasadasDaLateral, useNaoLidasDaLateral } from "./useContagensDaLateral";

type Selo = { valor: number | null | undefined; tom: "perigo" | "neutro"; rotulo: string };

/**
 * Contagem ao lado do item: só o número, alinhado à direita, como no Outlook. `perigo`
 * (o que está ATRASADO) muda a cor do número. Zero não desenha nada: um "0" permanente
 * ensina a ignorar o lugar onde o número aparece.
 */
function SeloDaLateral({ id, valor, tom, rotulo }: Selo & { id: string }) {
  if (!valor) return null;
  // O link tem `aria-label` (o nome da página), que encobre o conteúdo; o número chega
  // ao leitor de tela como DESCRIÇÃO do link, por `id`.
  return (
    <span id={id} className={cn("vx-lateral-aberta ml-auto shrink-0 pr-0.5 text-xs font-semibold tabular-nums", tom === "perigo" ? "text-destructive" : "text-sidebar-muted")}>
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

/**
 * A lateral: só as páginas, em grupos com rótulo pequeno. Logo, busca, avisos e conta
 * moram na barra superior; no celular, onde não há barra, o logo e a conta entram aqui.
 *
 * Aberto = superfície clara, barrinha à esquerda e ícone cheio na cor de destaque.
 *
 * ABRIR E RECOLHER: aberta e recolhida são o MESMO desenho, com as mesmas alturas. Só a
 * largura anima, e o que não cabe (rótulos, títulos de grupo, números) some e volta por
 * opacidade (`.vx-lateral-*`, no index.css). Os ícones não se mexem.
 */
export function AppSidebar() {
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

  return (
    <Sidebar>
      {isMobile && <SidebarHeader className="h-14 justify-center px-5 py-0">
        <img src={vionexLogo} alt="Vionex" className="h-7 w-auto self-start object-contain" />
      </SidebarHeader>}
      <SidebarContent className="px-2 pb-3 pt-1">
        <nav aria-label="Navegação principal">
          {getListaDaLateral(isAdmin).map((grupo, g) => {
            const idDoRotulo = `grupo-lateral-${grupo.id}`;
            return (
              <div key={grupo.id} className={cn(g > 0 && "mt-2")}>
                {grupo.rotulo && (
                  <div className="relative flex h-8 items-center px-2.5">
                    <p id={idDoRotulo} className="vx-lateral-aberta whitespace-nowrap text-xs font-semibold text-sidebar-muted">{grupo.rotulo}</p>
                    {/* Recolhida, um fio curto ocupa a mesma linha do título. */}
                    {!isMobile && <span aria-hidden="true" className="vx-lateral-recolhida absolute inset-x-2.5 h-px bg-sidebar-border" />}
                  </div>
                )}
                <ul aria-labelledby={grupo.rotulo ? idDoRotulo : undefined} className="space-y-0.5">
                  {grupo.itens.map(({ item, rotulo }) => {
                    const atual = itemAtual?.path === item.path;
                    const selo = selos[item.path];
                    const idDoSelo = `selo-lateral-${item.path.replace(/\W+/g, "")}`;
                    return <li key={item.path}>
                      <ComDica recolhida={recolhida} dica={`${rotulo}${selo?.valor ? ` · ${selo.valor} ${selo.rotulo}` : ""}`}>
                        <Link to={item.path} onClick={fecharGaveta} onPointerEnter={() => adiantarPagina(item.path)} onFocus={() => adiantarPagina(item.path)} aria-label={rotulo} aria-describedby={selo?.valor ? idDoSelo : undefined}
                          aria-current={atual ? "page" : undefined} className={classeDoItemDaLateral(atual)}>
                          <item.icon aria-hidden="true" filled={atual} className="h-5 w-5 shrink-0" />
                          <span className="vx-lateral-aberta truncate">{rotulo}</span>
                          {selo && <SeloDaLateral id={idDoSelo} {...selo} />}
                          {/* Recolhida, o número vira um ponto: cabe no ícone e ainda
                              avisa que há algo esperando. */}
                          {!isMobile && selo?.valor ? <span aria-hidden="true" className={cn("vx-lateral-recolhida absolute left-[1.375rem] top-1.5 h-2 w-2 rounded-full ring-2 ring-sidebar", selo.tom === "perigo" ? "bg-alerta" : "bg-sidebar-muted")} /> : null}
                        </Link>
                      </ComDica>
                    </li>;
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </SidebarContent>
      {isMobile && <SidebarFooter className="gap-0.5 border-t border-sidebar-border pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <a href={LINK_DE_AJUDA} className={classeDoItemDaLateral(false)}><CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0" />Ajuda</a>
        <MenuDaConta comNome aoNavegar={fecharGaveta} />
      </SidebarFooter>}
      {!isMobile && <SidebarFooter className="pt-0">
        <ComDica recolhida={recolhida} dica="Expandir menu">
          <button type="button" onClick={toggleSidebar} aria-label="Alternar navegação lateral" aria-expanded={!recolhida} aria-keyshortcuts="Control+B Meta+B"
            className={cn(classeDoItemDaLateral(false), "text-sidebar-muted")}>
            <ChevronsLeft aria-hidden="true" className="vx-lateral-seta h-5 w-5 shrink-0" />
            <span className="vx-lateral-aberta whitespace-nowrap">Recolher menu</span>
          </button>
        </ComDica>
      </SidebarFooter>}
    </Sidebar>
  );
}
