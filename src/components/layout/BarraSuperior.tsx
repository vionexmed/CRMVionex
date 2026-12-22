import type { ReactElement } from "react";
import { Link, useLocation } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import { NotificationBell } from "@/components/crm/NotificationBell";
import { MenuNovo } from "@/components/criar/MenuNovo";
import { CircleHelp, Keyboard, Mail, Settings } from "@/components/icones";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { BuscaGlobal } from "./BuscaGlobal";
import { MenuDaConta } from "./MenuDaConta";
import { CLASSE_DO_BOTAO_DA_BARRA, LINK_DE_AJUDA } from "./navegacao";
import { cn } from "@/lib/utils";

/** Botão de ícone precisa dizer o que é: o nome aparece embaixo, sob o cursor ou no foco. */
function ComDica({ dica, children }: { dica: string; children: ReactElement }) {
  return <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side="bottom">{dica}</TooltipContent></Tooltip>;
}

/**
 * A barra superior do desktop, como nos aplicativos do Microsoft 365: o logo à
 * esquerda, a busca no centro da janela e, à direita, criar e o que é da PESSOA (avisos, ajuda,
 * configurações e conta). A lateral fica só com as páginas.
 *
 * Ela e a lateral têm o mesmo fundo; o conteúdo é a folha que se apoia sobre os dois.
 */
export function BarraSuperior({ onAtalhos }: { onAtalhos: () => void }) {
  const { pathname } = useLocation();
  const emConfiguracoes = pathname === "/settings" || pathname.startsWith("/settings/") || pathname === "/team";
  return (
    <header role="banner" className="relative z-30 grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,30rem)_minmax(0,1fr)] items-center gap-4 bg-sidebar pl-4 pr-4 text-sidebar-foreground">
      <div className="flex items-center gap-2">
        <Link to="/dashboard" className="flex rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <img src={vionexLogo} alt="Vionex" className="h-6 w-auto object-contain" />
        </Link>
      </div>
      <BuscaGlobal />
      <div className="flex items-center justify-end gap-1">
        <MenuNovo className={CLASSE_DO_BOTAO_DA_BARRA} />
        <NotificationBell />
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Ajuda" className={CLASSE_DO_BOTAO_DA_BARRA}><CircleHelp aria-hidden="true" className="h-5 w-5" /></button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">Ajuda</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="min-w-60">
            <DropdownMenuItem onSelect={onAtalhos}><Keyboard aria-hidden="true" />Atalhos de teclado<DropdownMenuShortcut>?</DropdownMenuShortcut></DropdownMenuItem>
            <DropdownMenuItem asChild><a href={LINK_DE_AJUDA}><Mail aria-hidden="true" />Falar com o suporte</a></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ComDica dica="Configurações">
          <Link to="/settings" aria-label="Configurações" aria-current={emConfiguracoes ? "page" : undefined}
            className={cn(CLASSE_DO_BOTAO_DA_BARRA, emConfiguracoes && "bg-sidebar-ativo text-sidebar-primary")}>
            <Settings aria-hidden="true" filled={emConfiguracoes} className="h-5 w-5" />
          </Link>
        </ComDica>
        <span className="ml-2 flex"><MenuDaConta /></span>
      </div>
    </header>
  );
}
