import type { ReactElement } from "react";
import { Link, useLocation } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import { NotificationBell } from "@/components/crm/NotificationBell";
import { CircleHelp, PanelLeft, Settings } from "@/components/icones";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSidebar } from "@/components/ui/sidebar";
import { BuscaGlobal } from "./BuscaGlobal";
import { MenuDaConta } from "./MenuDaConta";
import { CLASSE_DO_BOTAO_DA_BARRA, LINK_DE_AJUDA } from "./navegacao";
import { cn } from "@/lib/utils";

/** Botão de ícone precisa dizer o que é: o nome aparece embaixo, sob o cursor ou no foco. */
function ComDica({ dica, children }: { dica: string; children: ReactElement }) {
  return <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side="bottom">{dica}</TooltipContent></Tooltip>;
}

/**
 * A barra superior do desktop, como nos aplicativos do Microsoft 365: menu e logo à
 * esquerda, a busca no centro da janela e, à direita, o que é da PESSOA (avisos, ajuda,
 * configurações e conta). A lateral fica só com as páginas.
 *
 * Ela e a lateral têm o mesmo fundo; o conteúdo é a folha que se apoia sobre os dois.
 */
export function BarraSuperior() {
  const { open, toggleSidebar } = useSidebar();
  const { pathname } = useLocation();
  const emConfiguracoes = pathname === "/settings" || pathname.startsWith("/settings/") || pathname === "/team";
  return (
    <header role="banner" className="relative z-30 grid h-12 shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,30rem)_minmax(0,1fr)] items-center gap-4 bg-sidebar pl-2.5 pr-4 text-sidebar-foreground">
      <div className="flex items-center gap-2">
        <ComDica dica={open ? "Recolher menu" : "Expandir menu"}>
          <button type="button" onClick={toggleSidebar} aria-label="Alternar navegação lateral" aria-expanded={open} className={CLASSE_DO_BOTAO_DA_BARRA}>
            <PanelLeft aria-hidden="true" className="h-5 w-5" />
          </button>
        </ComDica>
        <Link to="/dashboard" className="flex rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <img src={vionexLogo} alt="Vionex" className="h-6 w-auto object-contain" />
        </Link>
      </div>
      <BuscaGlobal />
      <div className="flex items-center justify-end gap-1">
        <NotificationBell />
        <ComDica dica="Ajuda">
          <a href={LINK_DE_AJUDA} aria-label="Ajuda" className={CLASSE_DO_BOTAO_DA_BARRA}><CircleHelp aria-hidden="true" className="h-5 w-5" /></a>
        </ComDica>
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
