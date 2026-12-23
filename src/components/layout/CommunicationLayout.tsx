import { Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Pencil } from "@/components/icones";
import { CanalDoFluxo } from "@/components/atendente/CanalDoFluxo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { emailsKeys } from "@/hooks/queries/useEmails";
import { useOrg } from "@/hooks/useOrg";
import { lazyChunk } from "@/lib/lazy-chunk";
import { cn } from "@/lib/utils";
import { getActiveNavItem, getVisibleNavigation } from "./navegacao";

// A casca entra no primeiro carregamento; o compositor, só quando alguém vai escrever.
const EmailComposeModal = lazyChunk(() => import("@/components/crm/EmailComposeModal").then((m) => ({ default: m.EmailComposeModal })));

/** Linha de módulos contínua, sem uma segunda sidebar competindo com os dados. */
export function AreaNavigation({ sectionId }: { sectionId: string }) {
  const { isAdmin } = useAuth();
  const { pathname } = useLocation();
  const section = getVisibleNavigation(isAdmin).find((section) => section.id === sectionId);
  const activeItem = getActiveNavItem(pathname);
  if (!section || section.items.length < 2) return null;
  return (
    <nav data-fiel aria-label={`Módulos de ${section.label}`} className="min-w-0 shrink-0 overflow-x-auto border-b border-border bg-card">
      <ul className="flex min-w-max gap-5 px-4 md:px-6">
        {section.items.map((item) => <li key={item.path}>
          <Link to={item.path} aria-current={activeItem?.path === item.path ? "page" : undefined}
            className={cn("flex min-h-11 items-center border-b-2 px-0.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              activeItem?.path === item.path ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground")}>
            {item.label}
          </Link>
        </li>)}
      </ul>
    </nav>
  );
}

const PARTES = [
  { rotulo: "Conversas", para: "/atendimento", admin: false },
  { rotulo: "Caixa de e-mail", para: "/inbox", admin: false },
  { rotulo: "Fluxo automático", para: "/atendimento/fluxo", admin: true },
];

/**
 * A página de Atendimento e as suas partes: as conversas (WhatsApp e Instagram), a caixa de
 * e-mail e, para quem administra, o fluxo automático. São endereços diferentes, então são links, e não abas de um só. Tudo
 * encosta nas bordas, em painéis que rolam por dentro.
 */
export function CommunicationLayout() {
  const { orgId } = useOrg();
  const { isAdmin } = useAuth();
  const { pathname, search } = useLocation();
  const qc = useQueryClient();
  /** `null` enquanto ninguém abriu: depois disso fica montado, para a janela fechar com a animação. */
  const [escrevendo, setEscrevendo] = useState<boolean | null>(null);
  // No celular, a conversa ou o e-mail aberto toma a tela toda, com o próprio voltar.
  const noFluxo = pathname.startsWith("/atendimento/fluxo");
  const lendo = /[?&](thread|mensagem)=/.test(search);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header data-fiel className={cn("flex h-14 shrink-0 items-center gap-6 border-b border-border bg-card px-4 md:px-5", lendo && "max-md:hidden")}>
        <h1 className="vx-titulo-painel max-md:sr-only">Atendimento</h1>
        <nav aria-label="Partes do Atendimento" className="flex h-full gap-6 overflow-x-auto">
          {PARTES.filter((p) => isAdmin || !p.admin).map((p) => (
            <Link key={p.para} to={p.para} aria-current={pathname === p.para || (noFluxo && p.para === "/atendimento/fluxo") ? "page" : undefined}
              className="vx-aba inline-flex h-full items-center whitespace-nowrap px-0.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              {p.rotulo}
            </Link>
          ))}
        </nav>
        {pathname === "/inbox" && <Button variant="outline" className="ml-auto shrink-0" onClick={() => setEscrevendo(true)}><Pencil aria-hidden="true" />Novo e-mail</Button>}
        {noFluxo && <CanalDoFluxo className="ml-auto max-md:hidden" />}
      </header>
      {/^\/atendimento\/fluxo(\/instagram)?\/?$/.test(pathname) && <div data-fiel className="shrink-0 border-b border-border bg-card px-4 py-2 md:hidden"><CanalDoFluxo /></div>}
      <div data-traco className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"><Outlet /></div>
      {escrevendo !== null && (
        <Suspense fallback={null}>
          <EmailComposeModal open={escrevendo} onOpenChange={setEscrevendo} onSent={() => {
            setEscrevendo(false);
            void qc.invalidateQueries({ queryKey: emailsKeys.all(orgId ?? "") });
          }} />
        </Suspense>
      )}
    </div>
  );
}

/**
 * replace impede que Voltar caia no alias novamente; OAuth e bookmarks conservam
 * parâmetros (`?thread=`, `#mensagem`). `canal` aplica o filtro de canal do
 * Atendimento por cima da query original, sem apagar o resto.
 */
export function LegacyChannelRedirect({ to, canal }: { to: string; canal?: string }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (canal) params.set("canal", canal);
  const query = params.toString();
  return <Navigate to={{ pathname: to, search: query ? `?${query}` : "", hash }} replace />;
}
