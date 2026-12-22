import { useNavigate } from "react-router-dom";
import { LogOut } from "@/components/icones";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { iniciais } from "./ListaV1";
import { ACCOUNT_ITEMS } from "./navegacao";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";

/** A foto de quem está logado ou, sem foto, as iniciais. */
export function FotoDaConta({ className }: { className?: string }) {
  const { profile } = useAuth();
  return (
    <Avatar className={cn("h-8 w-8", className)}>
      {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt="" className="object-cover" />}
      <AvatarFallback className="bg-primary-fill text-xs font-semibold text-primary-foreground">{iniciais(profile?.name)}</AvatarFallback>
    </Avatar>
  );
}

/**
 * O menu da conta, no canto direito da barra superior: quem está logado, em qual
 * empresa, as telas da conta e "Sair". No celular ele mora no rodapé da gaveta, com o
 * nome por extenso (`comNome`).
 */
export function MenuDaConta({ comNome = false, aoNavegar }: { comNome?: boolean; aoNavegar?: () => void }) {
  const navigate = useNavigate();
  const { profile, signOut, isAdmin } = useAuth();
  const { data: organizacao } = useOrganizacao();
  const nome = profile?.name || "Usuário";
  const empresa = organizacao?.nome?.trim();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Conta de ${nome}`}
          className={cn("flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar",
            comNome && "min-h-12 w-full gap-3 rounded-md px-2.5 text-left transition-colors hover:bg-sidebar-accent")}>
          <FotoDaConta />
          {comNome && <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-sidebar-accent-foreground">{nome}</span>
            {empresa && <span className="block truncate text-xs text-sidebar-muted">{empresa}</span>}
          </span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={comNome ? "start" : "end"} side={comNome ? "top" : "bottom"} sideOffset={8} className="w-72">
        <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2.5 font-normal">
          <FotoDaConta className="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{nome}</span>
            {profile?.email && <span className="block truncate text-xs text-muted-foreground">{profile.email}</span>}
            {empresa && <span className="block truncate text-xs text-muted-foreground">{empresa}</span>}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ACCOUNT_ITEMS.filter((item) => isAdmin || !item.adminOnly).map((item) => (
          <DropdownMenuItem key={item.path} onSelect={() => { aoNavegar?.(); navigate(item.path); }}>
            <item.icon aria-hidden="true" />{item.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}><LogOut aria-hidden="true" />Sair</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
