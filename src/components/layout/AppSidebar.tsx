import { Fragment, type ReactElement } from "react";
import { Link, useLocation } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import { CircleHelp } from "@/components/icones";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAuth } from "@/contexts/AuthContext";
import { formatarNumero } from "@/lib/formato";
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
    <span id={id} className={cn("ml-auto shrink-0 pr-0.5 text-xs font-semibold tabular-nums", tom === "perigo" ? "text-destructive" : "text-sidebar-muted")}>
      {valor > 99 ? "99+" : valor}<span className="sr-only"> {rotulo}{valor > 99 ? ` (${formatarNumero(valor)})` : ""}</span>
    </span>
  );
}

/** Recolhida, o rótulo vira dica ao lado do ícone. */
function ComDica({ recolhida, dica, children }: { recolhida: boolean; dica: string; children: ReactElement }) {
  if (!recolhida) return children;
  return <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side="right" sideOffset={8}>{dica}</TooltipContent></Tooltip>;
}

/**
 * A lateral: só as páginas, em grupos com rótulo pequeno. Logo, busca, avisos e conta
 * moram na barra superior; no celular, onde não há barra, o logo e a conta entram aqui.
 *
 * Aberto = superfície clara, barrinha à esquerda e ícone cheio na cor de destaque.
 * Recolhida, só os ícones, com o rótulo em dica.
 */
export function AppSidebar() {
  const { state, isMobile, setOpenMobile } = useSidebar();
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
      {isMobile && <SidebarHeader className="px-5 pb-1 pt-5">
        <img src={vionexLogo} alt="Vionex" className="h-7 w-auto self-start object-contain" />
      </SidebarHeader>}
      <SidebarContent className={cn("px-2 pb-3", isMobile ? "pt-3" : "pt-1")}>
        <nav aria-label="Navegação principal">
          {getListaDaLateral(isAdmin).map((grupo, g) => {
            const idDoRotulo = `grupo-lateral-${grupo.id}`;
            const comRotulo = !!grupo.rotulo && !recolhida;
            return <Fragment key={grupo.id}>
              {g > 0 && recolhida && <div role="separator" className="mx-2 my-2 h-px bg-sidebar-border" />}
              <div className={cn(g > 0 && !recolhida && "mt-3")}>
                {comRotulo && <p id={idDoRotulo} className="flex h-8 items-center px-2.5 text-xs font-semibold text-sidebar-muted">{grupo.rotulo}</p>}
                <ul aria-labelledby={comRotulo ? idDoRotulo : undefined} className="space-y-0.5">
                  {grupo.itens.map(({ item, rotulo }) => {
                    const atual = itemAtual?.path === item.path;
                    const selo = selos[item.path];
                    const idDoSelo = `selo-lateral-${item.path.replace(/\W+/g, "")}`;
                    return <li key={item.path}>
                      <ComDica recolhida={recolhida} dica={`${rotulo}${selo?.valor ? ` · ${selo.valor} ${selo.rotulo}` : ""}`}>
                        <Link to={item.path} onClick={fecharGaveta} aria-label={rotulo} aria-describedby={!recolhida && selo?.valor ? idDoSelo : undefined}
                          aria-current={atual ? "page" : undefined} className={classeDoItemDaLateral(recolhida, atual)}>
                          <item.icon aria-hidden="true" filled={atual} className="h-5 w-5 shrink-0" />
                          {!recolhida && <span className="truncate">{rotulo}</span>}
                          {!recolhida && selo && <SeloDaLateral id={idDoSelo} {...selo} />}
                          {/* Recolhida, o número vira um ponto: cabe no ícone e ainda
                              avisa que há algo esperando. */}
                          {recolhida && selo?.valor ? <span aria-hidden="true" className={cn("absolute right-1.5 top-1.5 h-2 w-2 rounded-full ring-2 ring-sidebar", selo.tom === "perigo" ? "bg-alerta" : "bg-sidebar-muted")} /> : null}
                        </Link>
                      </ComDica>
                    </li>;
                  })}
                </ul>
              </div>
            </Fragment>;
          })}
        </nav>
      </SidebarContent>
      {isMobile && <SidebarFooter className="gap-0.5 border-t border-sidebar-border pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <a href={LINK_DE_AJUDA} className={classeDoItemDaLateral(false, false)}><CircleHelp aria-hidden="true" className="h-5 w-5 shrink-0" />Ajuda</a>
        <MenuDaConta comNome aoNavegar={fecharGaveta} />
      </SidebarFooter>}
    </Sidebar>
  );
}
