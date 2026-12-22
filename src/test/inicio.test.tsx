// @vitest-environment jsdom
/** O Início: a conta de cada número, e a tela sem afirmar o que não sabe. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { limites, porEtapa, rankingDeVendas, receitaPorMes, resumirVendas, type Fechado } from "@/components/inicio/vendas";

type Resposta = { data?: unknown; count?: number | null; error: unknown };
const banco = vi.hoisted(() => ({ respostas: {} as Record<string, unknown>, gravado: [] as unknown[] }));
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
  rpc: () => Promise.resolve({ data: [{ whatsapp: false }], error: null }),
} }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: { id: "eu" }, profile: { name: "Ana Lima", org_id: "org" } }) }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org" }) }));

import { Agenda, Atencao } from "@/components/inicio/DoDia";
import { PrimeirosPassos } from "@/components/inicio/PrimeirosPassos";

/** Terça, 22 de dezembro de 2026. */
const AGORA = new Date(2026, 11, 22, 15);
const fechado = (status: "won" | "lost", close_date: string, value: number, owner_id = "a"): Fechado => ({ status, close_date, value, owner_id });
const aberto = (value: number, close_date: string | null, stage_id = "e1", chance = 50) => ({ value, close_date, stage_id, owner_id: "a", chance });
const resumir = (fechados: Fechado[], abertos: ReturnType<typeof aberto>[] = [], periodo: "mes" | "trimestre" | "ano" = "mes") =>
  resumirVendas({ abertos, fechados, periodo, agora: AGORA, chance: (d) => d.chance });

describe("a conta das vendas", () => {
  it("compara com o mesmo pedaço do período anterior, e não com ele inteiro", () => {
    expect(limites("mes", AGORA)).toMatchObject({ de: "2026-12-01", fim: "2026-12-31", deAntes: "2026-11-01", ateAntes: "2026-11-22" });
    expect(limites("trimestre", AGORA)).toMatchObject({ de: "2026-10-01", deAntes: "2026-07-01", ateAntes: "2026-09-21" });
    expect(limites("ano", AGORA)).toMatchObject({ de: "2026-01-01", deAntes: "2025-01-01", ateAntes: "2025-12-22" });
    // 31 de março contra fevereiro para no dia 28.
    expect(limites("mes", new Date(2026, 2, 31))).toMatchObject({ deAntes: "2026-02-01", ateAntes: "2026-02-28" });
  });

  it("vendido, taxa e ticket saem dos encerrados no período", () => {
    const r = resumir([
      fechado("won", "2026-12-01", 100), fechado("won", "2026-12-20", 300), fechado("lost", "2026-12-10", 999), fechado("lost", "2026-12-11", 1),
      fechado("won", "2026-11-22", 200), fechado("won", "2026-11-25", 5000),
    ]);
    expect(r.atual).toMatchObject({ total: 400, quantidade: 2, encerrados: 4, taxa: 50, ticket: 200 });
    // O ganho de 25 de novembro fica fora da comparação: ainda não era dia 25 em dezembro.
    expect(r.variacao).toEqual({ vendido: 100, ticket: 0, taxa: -50 });
  });

  it("sem base não inventa porcentagem nem taxa", () => {
    const r = resumir([]);
    expect(r.atual).toMatchObject({ total: 0, taxa: null, ticket: null });
    expect(resumir([fechado("won", "2026-12-02", 10)]).variacao).toEqual({ vendido: null, ticket: null, taxa: null });
  });

  it("previsão é o vendido mais o aberto que fecha até o fim do período, pela chance", () => {
    const r = resumir([fechado("won", "2026-12-05", 1000)], [aberto(200, "2026-12-30"), aberto(100, "2026-12-01"), aberto(9000, "2027-01-10"), aberto(9000, null)]);
    expect(r.previsao).toBe(1150);
    expect(r.aberto).toEqual({ total: 18300, quantidade: 4 });
  });

  it("a receita tem doze meses, com o corrente por último e zero no que não vendeu", () => {
    const m = receitaPorMes([fechado("won", "2026-12-31", 7), fechado("won", "2026-01-01", 5), fechado("won", "2025-12-31", 99), fechado("lost", "2026-06-01", 99)], AGORA);
    expect(m.map((x) => x.total)).toEqual([5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7]);
    expect(m[11].chave).toBe("2026-12");
  });

  it("etapa vazia aparece no funil, e quem não vendeu fica fora do ranking", () => {
    expect(porEtapa([{ id: "e1", name: "Lead" }, { id: "e2", name: "Proposta" }], [aberto(10, null), aberto(5, null)]))
      .toEqual([{ id: "e1", nome: "Lead", total: 15, quantidade: 2 }, { id: "e2", nome: "Proposta", total: 0, quantidade: 0 }]);
    const r = rankingDeVendas([fechado("won", "2026-12-02", 10, "a"), fechado("won", "2026-12-02", 30, "b"), fechado("lost", "2026-12-02", 90, "c")],
      [{ id: "a", nome: "A" }, { id: "b", nome: "B" }, { id: "c", nome: "C" }], limites("mes", AGORA));
    expect(r.map((p) => [p.nome, p.total])).toEqual([["B", 30], ["A", 10]]);
  });
});

const horas = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const montar = (ui: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{ui}</MemoryRouter>
  </QueryClientProvider>,
);
beforeEach(() => { banco.respostas = {}; banco.gravado = []; localStorage.clear(); });
afterEach(cleanup);

describe("precisa de atenção", () => {
  it("sem nada pendente diz que está em dia, e não lista zero", async () => {
    montar(<Atencao dono={null} />);
    expect(await screen.findByText("Tudo em dia")).toBeVisible();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("conta só a conversa em que o cliente falou por último, e leva à fila", async () => {
    const m = { canal: "whatsapp", message_type: "text", status: "" };
    banco.respostas = { mensagens_do_atendimento: { data: [
      { ...m, id: "2", contact_id: "c1", direction: "inbound", de: "5511987654321", para: "x", body: "Consegue hoje?", created_at: horas(-1) },
      { ...m, id: "3", contact_id: "c2", direction: "outbound", de: "x", para: "5511911112222", body: "Já respondi", created_at: horas(-1) },
    ], error: null } };
    montar(<Atencao dono={null} />);
    const link = await screen.findByRole("link", { name: /Conversas esperando resposta/ });
    expect(within(link).getByText("1")).toBeVisible();
    expect(link).toHaveAttribute("href", "/atendimento?fila=aguardando");
  });

  it("consulta que falhou é dita, e não vira 'tudo em dia'", async () => {
    banco.respostas = { orcamentos: { data: null, error: { message: "caiu" } } };
    montar(<Atencao dono={null} />);
    expect(await screen.findByText(/Não foi possível carregar/)).toBeVisible();
    expect(screen.queryByText("Tudo em dia")).toBeNull();
  });
});

describe("a agenda de hoje", () => {
  it("concluir uma atrasada grava a conclusão", async () => {
    banco.respostas = { "activities:lt:due_date": { data: [{ id: "a1", type: "call", title: "Ligar para Rui", due_date: horas(-30), completed_at: null }], error: null } };
    montar(<Agenda dono="eu" />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Concluir Ligar para Rui" }));
    await waitFor(() => expect(banco.gravado).toEqual([{ completed_at: expect.any(String) }]));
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
  });
});
