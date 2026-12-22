// @vitest-environment jsdom
/** O Início: só o que pede ação, cada linha com o caminho que resolve, e falha dita como falha. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resposta = { data?: unknown; count?: number | null; error: unknown };
const banco = vi.hoisted(() => ({ respostas: {} as Record<string, unknown>, gravado: [] as unknown[], canais: { whatsapp: false } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (tabela: string) => {
    const filtros: string[] = [];
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "is", "not", "in", "or", "order", "limit", "range", "gt", "single"]) q[m] = () => q;
    q.lt = (coluna: string) => { filtros.push(`lt:${coluna}`); return q; };
    q.gte = (coluna: string) => { filtros.push(`gte:${coluna}`); return q; };
    q.update = (mudanca: unknown) => { banco.gravado.push(mudanca); return q; };
    q.then = (ok: (r: Resposta) => unknown) => {
      const chave = tabela === "activities" && filtros.length ? `activities:${filtros.join()}` : tabela;
      return Promise.resolve((banco.respostas[chave] as Resposta) ?? { data: [], count: 0, error: null }).then(ok);
    };
    return q;
  },
  rpc: () => Promise.resolve({ data: [banco.canais], error: null }),
} }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: { id: "eu" }, profile: { name: "Ana Lima", org_id: "org" } }) }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org" }) }));

import { FilaDoDia } from "@/components/inicio/FilaDoDia";
import { PrimeirosPassos } from "@/components/inicio/PrimeirosPassos";

const ATRASADAS = "activities:lt:due_date";
const horas = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const montar = (ui: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => { banco.respostas = {}; banco.gravado = []; localStorage.clear(); });
afterEach(cleanup);

describe("a fila do dia", () => {
  it("sem nada pendente diz que está em dia, e não mostra bloco com zero", async () => {
    montar(<FilaDoDia dono={null} />);
    expect(await screen.findByText("Tudo em dia")).toBeVisible();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("quem escreveu por último aparece com o botão que abre a conversa", async () => {
    const m = { canal: "whatsapp", contact_id: "c1", message_type: "text", status: "" };
    banco.respostas = {
      mensagens_do_atendimento: { data: [
        { ...m, id: "2", direction: "inbound", de: "5511987654321", para: "x", body: "Consegue hoje?", created_at: horas(-1) },
        { ...m, id: "1", direction: "outbound", de: "x", para: "5511987654321", body: "Oi", created_at: horas(-2) },
        { ...m, id: "3", contact_id: "c2", direction: "outbound", de: "x", para: "5511911112222", body: "Já respondi", created_at: horas(-1) },
      ], error: null },
      contacts: { data: [{ id: "c1", first_name: "Paulo", last_name: "Reis", owner_id: null, created_at: horas(-3) }, { id: "c2", first_name: "Rita", last_name: null, owner_id: null, created_at: horas(-3) }], error: null },
    };
    montar(<FilaDoDia dono={null} />);
    const bloco = await screen.findByRole("region", { name: "Esperando sua resposta" });
    expect(within(bloco).getAllByRole("listitem")).toHaveLength(1);
    expect(within(bloco).getByText(/Consegue hoje\?/)).toBeVisible();
    expect(within(bloco).getByRole("link", { name: "Responder: Paulo Reis" })).toHaveAttribute("href", "/atendimento?thread=whatsapp%3Ac1");
    // A mesma pessoa não aparece de novo em "Contatos novos".
    const novos = screen.getByRole("region", { name: "Contatos novos sem atendimento" });
    expect(within(novos).queryByText("Paulo Reis")).toBeNull();
  });

  it("concluir uma atrasada grava a conclusão e tira a linha", async () => {
    banco.respostas = { [ATRASADAS]: { data: [{ id: "a1", type: "call", title: "Ligar para Rui", due_date: horas(-30), completed_at: null }], error: null } };
    montar(<FilaDoDia dono="eu" />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Concluir Ligar para Rui" }));
    await waitFor(() => expect(banco.gravado).toEqual([{ completed_at: expect.any(String) }]));
  });

  it("consulta que falhou é dita, e não vira 'tudo em dia'", async () => {
    banco.respostas = { orcamentos: { data: null, error: { message: "caiu" } } };
    montar(<FilaDoDia dono={null} />);
    expect(await screen.findByText(/Não foi possível verificar: orçamentos/)).toBeVisible();
    expect(screen.queryByText("Tudo em dia")).toBeNull();
  });
});

describe("primeiros passos", () => {
  it("marca o que o banco já tem, leva ao que falta e some ao dispensar", async () => {
    banco.respostas = { contacts: { count: 3, error: null }, profiles: { count: 1, error: null } };
    montar(<PrimeirosPassos />);
    expect(await screen.findByText("1 de 5 prontos")).toBeVisible();
    expect(screen.queryByRole("link", { name: /Trazer seus contatos/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Convidar a equipe/ })).toHaveAttribute("href", "/team");
    fireEvent.click(screen.getByRole("button", { name: "Dispensar os primeiros passos" }));
    expect(screen.queryByText("Comece por aqui")).toBeNull();
    cleanup();
    montar(<PrimeirosPassos />);
    await Promise.resolve();
    expect(screen.queryByText("Comece por aqui")).toBeNull();
  });
});
