import type { ReactNode } from "react";
import { Link, Outlet, useLocation, useSearchParams } from "react-router-dom";
import { useAgente } from "@/components/agente/agente";
import { ChevronLeft, ChevronRight } from "@/components/icones";
import { PageShell } from "@/components/layout/PageShell";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { enderecoDaSecao, gruposVisiveis, secaoAberta } from "./secoes";

export function useSecaoAberta() {
  const { isAdmin } = useAuth();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  return secaoAberta(pathname, params.get("aba"), isAdmin);
}

/**
 * A moldura das Configurações. No computador, o menu das seções fica à esquerda e não sai da
 * vista. No celular ele é uma tela própria (`/settings`): escolhe-se a seção, e cada seção
 * tem o caminho de volta para a lista.
 */
export function ConfiguracoesLayout() {
  const { isAdmin } = useAuth();
  const temIa = useAgente().ligado;
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const aberta = useSecaoAberta();
  const naLista = pathname.replace(/\/+$/, "") === "/settings" && !params.get("aba");

  return (
    <div className="lg:grid lg:grid-cols-[14rem_minmax(0,60rem)] lg:items-start lg:gap-10">
      <nav data-fiel aria-label="Seções de Configurações" className={cn("lg:sticky lg:top-0", !naLista && "max-lg:hidden")}>
        <p className="vx-titulo-tela mb-4 lg:mb-3 lg:px-3 lg:text-xl">Configurações</p>
        {gruposVisiveis(isAdmin, temIa).map((g) => (
          <div key={g.rotulo} className="mb-5 lg:mb-4">
            <p className="px-3 pb-1.5 text-xs font-semibold text-muted-foreground">{g.rotulo}</p>
            <ul className="max-lg:divide-y max-lg:divide-border max-lg:overflow-hidden max-lg:rounded-lg max-lg:bg-card max-lg:shadow-card">
              {g.secoes.map((s) => {
                const ativa = s === aberta;
                return (
                  <li key={s.rotulo}>
                    <Link to={enderecoDaSecao(s)} aria-current={ativa && !naLista ? "page" : undefined}
                      className={cn("flex min-h-12 items-center gap-3 px-3 text-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:min-h-8 lg:rounded-md",
                        ativa && "lg:bg-accent lg:font-semibold lg:text-accent-foreground")}>
                      <s.icone aria-hidden="true" filled={ativa} className={cn("h-5 w-5 shrink-0 text-muted-foreground lg:h-4 lg:w-4", ativa && "lg:text-accent-foreground")} />
                      <span className="min-w-0 flex-1 truncate">{s.rotulo}</span>
                      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground lg:hidden" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("min-w-0", naLista && "max-lg:hidden")}>
        <Link to="/settings" className="-ml-1.5 mb-1 inline-flex h-11 items-center gap-1 rounded-md px-1.5 text-sm text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
          <ChevronLeft aria-hidden="true" className="h-4 w-4" />Configurações
        </Link>
        <Outlet />
      </div>
    </div>
  );
}

/** Uma tela das Configurações: título e descrição vêm da própria seção. */
export function TelaDaSecao({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const secao = useSecaoAberta();
  return <PageShell title={secao.rotulo} description={secao.descricao} actions={actions}>{children}</PageShell>;
}
