// @vitest-environment jsdom
/**
 * A casca: a lateral e a barra do celular. O que se protege aqui quebra em SILÊNCIO -- um selo que mostra "0"
 * para sempre porque a coluna não existe, ou um ícone de ajuda que não abre
 * nada -- e não aparece em captura de tela.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

type Resposta = { data?: unknown; count?: number | null; error: unknown };
const banco = vi.hoisted(() => ({
  respostas: {} as Record<string, { data?: unknown; count?: number | null; error: unknown }>,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "lt", "in", "order"]) q[m] = () => q;
    q.maybeSingle = () => { const r = Promise.resolve(banco.respostas[tabela] ?? { data: null, error: null }); return Object.assign(r, { throwOnError: () => r }); };
    q.throwOnError = () => q;
    q.then = (ok: (r: Resposta) => unknown) => Promise.resolve(banco.respostas[tabela] ?? { data: [], count: 0, error: null }).then(ok);
    return q;
  },
} }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: true, profile: { name: "Pessoa Teste", email: "pessoa@example.test", org_id: "org" }, signOut: vi.fn() }) }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org" }) }));
vi.mock("@/components/crm/NotificationBell", () => ({ NotificationBell: (): null => null }));

import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppHeader } from "@/components/layout/AppHeader";

afterEach(() => { cleanup(); banco.respostas = {}; });

function montar(ui: React.ReactNode) {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={["/contacts"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TooltipProvider><SidebarProvider>{ui}</SidebarProvider></TooltipProvider>
    </MemoryRouter>
  </QueryClientProvider>);
}

const lateral = () => montar(<AppSidebar />);

describe("selos da lateral", () => {
  it("mostra atrasadas e não lidas com nome acessível", async () => {
    banco.respostas = {
      activities: { count: 5, error: null },
      whatsapp_messages: { count: 12, error: null },
      organizations: { data: { name: "Padaria Sol", plan: "pro", settings: { segment: "Clínicas" } }, error: null },
    };
    lateral();
    await waitFor(() => expect(screen.getByRole("link", { name: "Atividades" })).toHaveAccessibleDescription("5 atrasadas"));
    await waitFor(() => expect(screen.getByRole("link", { name: "Atendimento" })).toHaveAccessibleDescription("12 não lidas"));
  });

  /**
   * `whatsapp_messages.lida_em` nasce numa migração que pode não estar
   * aplicada: o PostgREST responde 42703. O selo SOME -- um "0" diria que não
   * há nada por ler, o que é mentira.
   */
  it("coluna ausente apaga o selo em vez de mostrar zero", async () => {
    banco.respostas = {
      activities: { count: 3, error: null },
      whatsapp_messages: { count: null, error: { code: "42703", message: "column whatsapp_messages.lida_em does not exist" } },
    };
    lateral();
    await waitFor(() => expect(screen.getByRole("link", { name: "Atividades" })).toHaveAccessibleDescription("3 atrasadas"));
    const comunicacao = screen.getByRole("link", { name: "Atendimento" });
    expect(comunicacao).not.toHaveAttribute("aria-describedby");
    expect(within(comunicacao).queryByText("0")).toBeNull();
  });

  it("zero não desenha selo", async () => {
    banco.respostas = { activities: { count: 0, error: null }, whatsapp_messages: { count: 0, error: null } };
    lateral();
    await waitFor(() => expect(screen.getByRole("link", { name: "Atividades" })).toBeVisible());
    expect(screen.getByRole("link", { name: "Atividades" })).not.toHaveAttribute("aria-describedby");
  });
});

describe("o que é da pessoa e da empresa", () => {
  it("a empresa no topo leva ao Início, e Buscar e Novo estão à mão", async () => {
    banco.respostas = { organizations: { data: { name: "Padaria Central" }, error: null } };
    const onBuscar = vi.fn();
    montar(<AppSidebar onBuscar={onBuscar} />);
    expect(await screen.findByText("Padaria Central")).toBeVisible();
    expect(screen.getByRole("link", { name: "Ir para o Início" })).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("button", { name: "Novo" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Configurações" })).toHaveAttribute("href", "/settings");
    fireEvent.click(screen.getByRole("button", { name: "Buscar no CRM" }));
    expect(onBuscar).toHaveBeenCalled();
  });

  it("o menu da conta traz a pessoa, a ajuda e Sair", async () => {
    const onAtalhos = vi.fn();
    montar(<AppSidebar onAtalhos={onAtalhos} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /^Conta de / }), { key: "Enter" });
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("pessoa@example.test")).toBeVisible();
    expect(within(menu).getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Configurações", "Atalhos de teclado?", "Falar com o suporte", "Sair"]);
    expect(within(menu).getByRole("menuitem", { name: /suporte/i })).toHaveAttribute("href", expect.stringMatching(/^mailto:contato@iabrazil\.com/));
    fireEvent.click(within(menu).getByRole("menuitem", { name: /Atalhos de teclado/ }));
    expect(onAtalhos).toHaveBeenCalled();
  });

  it("o selo de notificações carrega o total no nome acessível", () => {
    const sino = readFileSync("src/components/crm/NotificationBell.tsx", "utf8");
    expect(sino).toMatch(/naoLidas > 0 \? `Notificações: /);
    expect(sino).toContain("aria-label={rotuloAcessivel}");
  });

  it("só o celular tem barra em cima", () => {
    const casca = readFileSync("src/components/layout/AppLayout.tsx", "utf8");
    expect(casca).toMatch(/\{isMobile && [^\n]*<AppHeader/);
  });

  it("a barra do celular tem menu, logo e busca, com alvo de toque de 44px", () => {
    montar(<AppHeader onOpenSearch={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Alternar navegação lateral" })).toHaveClass("min-h-11");
    expect(screen.getByRole("button", { name: "Buscar no CRM" })).toHaveClass("h-11");
    expect(screen.getByRole("link", { name: "Ir para o Início" })).toBeVisible();
  });
});
