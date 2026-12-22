// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { CARTOES_POR_VEZ, DealsKanban } from "@/components/crm/DealsKanban";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { nomeDaAtividade } from "@/components/negocios/sinais";
import { formatarMoeda, formatarMoedaInteira } from "@/lib/formato";
import type { DealWithRelations } from "@/lib/api/deals";

beforeAll(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
});

const etapa = { id: "e1", name: "Entrada", order: 0, pipeline_id: "f", org_id: "o", color: null, created_at: null, win_probability: null } as never;
const negocio = (i: number, p: object = {}) =>
  ({ id: `d${i}`, title: `Negócio ${i}`, value: 10, currency: "BRL", stage_id: "e1", status: "open", created_at: "2026-12-01T10:00:00Z", atividades: [], ...p }) as unknown as DealWithRelations;

const quadro = (deals: DealWithRelations[]) => render(
  <MemoryRouter>
    <DealsKanban deals={deals} stages={[etapa]} onDragEnd={vi.fn()} onDealClick={vi.fn()} onAddDeal={vi.fn()} onMarkWon={vi.fn()} onMarkLost={vi.fn()} />
  </MemoryRouter>,
);

describe("o Pipeline aguenta a base real", () => {
  it("desenha só o começo da coluna, mas conta e soma todos", () => {
    const { container } = quadro(Array.from({ length: 900 }, (_, i) => negocio(i)));
    expect(container.querySelectorAll(".vx-deal-card")).toHaveLength(CARTOES_POR_VEZ);
    expect(screen.getByText("900 negócios")).toBeInTheDocument();
    expect(screen.getByText(/9\.000,00/)).toBeInTheDocument();
  });

  it("moeda ou tipo de atividade fora do padrão não derruba a tela", () => {
    for (const moeda of ["R$", "real", "US", "BRL "]) {
      expect(formatarMoeda(10, moeda)).toMatch(/10,00/);
      expect(formatarMoedaInteira(10, moeda)).toMatch(/10/);
    }
    expect(nomeDaAtividade({ type: "visita" as never, title: null })).toBe("Atividade");
    quadro([negocio(1, { currency: "R$" })]);
    expect(screen.getByText("Negócio 1")).toBeInTheDocument();
  });

  it("um erro numa tela não derruba as outras", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const quebrar = () => { throw new Error("x"); };
    const quebra = createElement(quebrar);
    const { rerender } = render(<ErrorBoundary chave="/deals">{quebra}</ErrorBoundary>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<ErrorBoundary chave="/contacts"><p>Contatos</p></ErrorBoundary>);
    expect(screen.getByText("Contatos")).toBeInTheDocument();
    erro.mockRestore();
  });
});
