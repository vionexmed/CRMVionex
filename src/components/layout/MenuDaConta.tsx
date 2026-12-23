import { useNavigate } from "react-router-dom";
import { ChevronsUpDown, Keyboard, LogOut, Mail } from "@/components/icones";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { comLicenca } from "@/lib/ficha-aberta";
import { cn } from "@/lib/utils";
import { iniciais } from "./ListaV1";
import { itensDaConta, LINK_DE_AJUDA } from "./navegacao";
import { useAcesso } from "@/hooks/queries/useAcesso";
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

/** Quem está logado, no rodapé da lateral: a conta, a ajuda e "Sair". */
export function MenuDaConta({ aoNavegar, onAtalhos }: { aoNavegar?: () => void; onAtalhos?: () => void }) {
  const navigate = useNavigate();
  const { profile, signOut, isAdmin } = useAuth();
  const { plataforma } = useAcesso();
  const { data: organizacao } = useOrganizacao();
  const nome = profile?.name || "Usuário";
  const empresa = organizacao?.nome?.trim();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Conta de ${nome}`}
          className="vx-nav-item mt-1 flex h-10 w-full items-center gap-2.5 overflow-hidden rounded-md px-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring max-md:h-12">
          <FotoDaConta className="h-7 w-7 shrink-0" />
          <span className="vx-lateral-aberta min-w-0 flex-1 truncate text-sm text-sidebar-accent-foreground">{nome}</span>
          <ChevronsUpDown aria-hidden="true" className="vx-lateral-aberta h-4 w-4 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" sideOffset={8} className="w-72">
        <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2.5 font-normal">
          <FotoDaConta className="h-10 w-10" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{nome}</span>
            {profile?.email && <span className="block truncate text-xs text-muted-foreground">{profile.email}</span>}
            {empresa && <span className="block truncate text-xs text-muted-foreground">{empresa}</span>}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {itensDaConta(isAdmin, plataforma).map((item) => (
          <DropdownMenuItem key={item.path} onSelect={() => { aoNavegar?.(); comLicenca(() => navigate(item.path)); }}>
            <item.icon aria-hidden="true" />{item.label}
          </DropdownMenuItem>
        ))}
        {onAtalhos && <DropdownMenuItem onSelect={onAtalhos}><Keyboard aria-hidden="true" />Atalhos de teclado<DropdownMenuShortcut>?</DropdownMenuShortcut></DropdownMenuItem>}
        <DropdownMenuItem asChild><a href={LINK_DE_AJUDA}><Mail aria-hidden="true" />Falar com o suporte</a></DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}><LogOut aria-hidden="true" />Sair</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
