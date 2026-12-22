import { Link } from "react-router-dom";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import { NotificationBell } from "@/components/crm/NotificationBell";
import { MenuNovo } from "@/components/criar/MenuNovo";
import { Search } from "@/components/icones";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { CLASSE_DO_BOTAO_DA_BARRA } from "./navegacao";

interface AppHeaderProps { onOpenSearch: () => void }

/**
 * A barra do CELULAR: menu, logo, busca e avisos. No desktop quem faz esse papel é a
 * `BarraSuperior`; o AppLayout monta uma ou outra. O nome da tela não entra aqui: ele é
 * o título logo abaixo, e repetido nas duas linhas gastava altura sem dizer nada novo.
 */
export function AppHeader({ onOpenSearch }: AppHeaderProps) {
  const { openMobile } = useSidebar();
  return (
    <header role="banner" data-fiel className="relative z-30 flex h-14 shrink-0 items-center gap-1 border-b border-sidebar-border bg-sidebar px-1.5 md:hidden">
      <SidebarTrigger className="min-h-11 min-w-11" aria-label="Alternar navegação lateral" aria-expanded={openMobile} />
      <Link to="/dashboard" className="flex min-h-11 items-center rounded px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <img src={vionexLogo} alt="Vionex" className="h-6 w-auto object-contain" />
      </Link>
      {/* A mesma busca compartilhada do ⌘K. */}
      <button type="button" onClick={onOpenSearch} aria-label="Buscar no CRM" className={cn(CLASSE_DO_BOTAO_DA_BARRA, "ml-auto h-11 w-11")}>
        <Search aria-hidden="true" className="h-5 w-5" />
      </button>
      <MenuNovo className={cn(CLASSE_DO_BOTAO_DA_BARRA, "h-11 w-11")} />
      <NotificationBell />
    </header>
  );
}
