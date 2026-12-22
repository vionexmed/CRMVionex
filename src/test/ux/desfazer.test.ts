/**
 * "Desfazer" tem de devolver o que ERA. Reabrir um ganho não basta: aberto, `close_date` é a
 * previsão, e ela tinha sido trocada pelo dia do fechamento.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { agruparPor } from "@/lib/utils";
import type { DealWithRelations } from "@/lib/api/deals";

const gravado = vi.hoisted(() => [] as { tabela: string; valores: Record<string, unknown>; filtros: unknown[][] }[]);
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (tabela: string) => ({
  update: (valores: Record<string, unknown>) => {
    const registro = { tabela, valores, filtros: [] as unknown[][] };
    gravado.push(registro);
    const consulta: Record<string, unknown> = { then: (ok: (r: unknown) => void) => Promise.resolve({ error: null }).then(ok) };
    for (const f of ["eq", "in", "neq"]) consulta[f] = (...args: unknown[]) => { registro.filtros.push([f, ...args]); return consulta; };
    return consulta;
  },
}) } }));
import { dealsApi } from "@/lib/api/deals";

const negocio = (extra: Record<string, unknown> = {}) => ({
  id: "d1", stage_id: "e1", status: "open", close_date: "2027-01-15", loss_reason_id: null, loss_reason: null,
  etapa_desde: "2026-11-01T00:00:00Z", contact: null, ...extra,
}) as unknown as DealWithRelations;

beforeEach(() => { gravado.length = 0; });

describe("negócio", () => {
  it("volta etapa, situação, previsão e motivo", async () => {
    await dealsApi.voltarAtras(negocio());
    expect(gravado[0]).toMatchObject({
      tabela: "deals", filtros: [["eq", "id", "d1"]],
      valores: { stage_id: "e1", status: "open", close_date: "2027-01-15", loss_reason_id: null, loss_reason: null },
    });
    expect(gravado[0].valores).not.toHaveProperty("oportunidade_em");
  });

  it("devolve há quanto tempo está na etapa, em outra gravação", async () => {
    await dealsApi.voltarAtras(negocio());
    expect(gravado[0].valores).not.toHaveProperty("etapa_desde");
    expect(gravado[1].valores).toEqual({ etapa_desde: "2026-11-01T00:00:00Z" });
  });

  it("devolve a data de oportunidade quando o banco a tem", async () => {
    await dealsApi.voltarAtras(negocio({ oportunidade_em: null }));
    expect(gravado[0].valores).toHaveProperty("oportunidade_em", null);
  });

  it("a pessoa que o banco avançou volta ao estágio dela", async () => {
    await dealsApi.voltarAtras(negocio({ contact: { id: "c1", lifecycle_stage: "contacted", qualified_at: null, qualified_by: null } }));
    const pessoa = gravado.find((g) => g.tabela === "contacts")!;
    expect(pessoa.valores).toEqual({ lifecycle_stage: "contacted", qualified_at: null, qualified_by: null });
    expect(pessoa.filtros).toContainEqual(["in", "lifecycle_stage", ["opportunity", "customer"]]);
  });

  it.each(["customer", "disqualified"])("quem já era %s não é tocado", async (estagio) => {
    await dealsApi.voltarAtras(negocio({ contact: { id: "c1", lifecycle_stage: estagio } }));
    expect(gravado.some((g) => g.tabela === "contacts")).toBe(false);
  });
});

it("em lote, cada um volta ao que era", () => {
  const itens = [{ id: "1", dono: "a" }, { id: "2", dono: null }, { id: "3", dono: "a" }, { id: "1", dono: "a" }];
  expect([...agruparPor(itens, (i) => i.dono)]).toEqual([["a", ["1", "3"]], [null, ["2"]]]);
});
