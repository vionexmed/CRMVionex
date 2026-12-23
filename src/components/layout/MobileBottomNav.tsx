import { Link, useLocation, useNavigate } from "react-router-dom";
import { MoreHorizontal } from "@/components/icones";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAgente } from "@/components/agente/agente";
import { useAuth } from "@/contexts/AuthContext";
import { useAcesso } from "@/hooks/queries/useAcesso";
import { ABAS_CELULAR, getActiveNavItem, getActiveSection, gruposDoMenuMais } from "./navegacao";
import { cn } from "@/lib/utils";

const CLASSE_DA_ABA = "flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded px-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

/**
 * Quatro telas fixas; "Mais" traz as outras e a conta, da mesma fonte. A aba acende para a
 * área toda: em Empresas é Contatos, a mesma área das abas do topo. "Mais" acende no resto.
 */
export function MobileBottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAdmin } = useAuth();
  const { ligado } = useAgente();
  const { plataforma } = useAcesso();
  const aberta = getActiveNavItem(pathname)?.path;
  const area = getActiveSection(pathname);
  const daArea = (url: string) => area !== null && getActiveSection(url) === area;
  const noMais = !!aberta && !ABAS_CELULAR.some((aba) => daArea(aba.url));
  return (
    <nav data-fiel className="fixed inset-x-0 bottom-0 z-50 flex min-h-14 items-center justify-around border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Navegação principal no celular">
      {ABAS_CELULAR.map((aba) => {
        const ativa = daArea(aba.url);
        return (
          <Link key={aba.url} to={aba.url} aria-current={aba.url === aberta ? "page" : ativa ? "true" : undefined} className={cn(CLASSE_DA_ABA, ativa ? "text-primary" : "text-muted-foreground")}>
            <aba.icon aria-hidden="true" filled={ativa} className="h-5 w-5" /><span className="text-xs font-medium">{aba.title}</span>
          </Link>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="Mais opções de navegação" className={cn(CLASSE_DA_ABA, noMais ? "text-primary" : "text-muted-foreground")}>
            <MoreHorizontal aria-hidden="true" className="h-5 w-5" /><span className="text-xs font-medium">Mais</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="mb-2 max-h-[70dvh] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto">
          {gruposDoMenuMais(isAdmin, ligado, plataforma).map((grupo, i) => (
            <div key={grupo.id}>
              {i > 0 && <DropdownMenuSeparator />}
              {grupo.items.map((item) => (
                <DropdownMenuItem key={item.url} onSelect={() => navigate(item.url)} className={cn("min-h-11 gap-2", aberta === item.url && "bg-accent")}>
                  <item.icon aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />{item.title}
                </DropdownMenuItem>
              ))}
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
