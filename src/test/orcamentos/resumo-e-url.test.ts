/**
 * Resumo da lista de orçamentos e o estado de visão na URL.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  casaComBusca, contarPorSituacao, FILTROS_DE_ORCAMENTO, ordenarOrcamentos, passaNoFiltro, resumirOrcamentos, situacaoDe,
} from "@/lib/orcamento-resumo";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";

let n = 0;
function orc(p: Partial<OrcamentoComRelacoes> & { total?: number }): OrcamentoComRelacoes {
  n++;
  return {
    id: String(n), numero: n, status: "rascunho", moeda: "BRL", desconto: 0,
    valido_ate: null, decidido_em: null, created_at: `2026-01-${String(10 + (n % 15))}T00:00:00Z`,
    updated_at: "2026-01-01T00:00:00Z",
    itens: [{ preco_unit: p.total ?? 100, quantidade: 1, desconto: 0 }],
    ...p,
  } as unknown as OrcamentoComRelacoes;
}

describe("resumirOrcamentos", () => {
  const agora = new Date("2026-05-15T12:00:00");

  it("conta em aberto, aprovado do mês pela decisão e taxa", () => {
    const r = resumirOrcamentos([
      orc({ status: "enviado", total: 200 }),
      orc({ status: "rascunho", total: 999 }),
      orc({ status: "aprovado", total: 300, decidido_em: "2026-05-02T10:00:00" }),
      orc({ status: "aprovado", total: 50, decidido_em: "2026-04-28T10:00:00" }),
      orc({ status: "recusado", total: 10 }),
    ], agora);
    expect(r.emAberto).toEqual({ quantidade: 1, valor: { BRL: 200 } });
    expect(r.aprovadoNoMes).toEqual({ quantidade: 1, valor: { BRL: 300 } });
    expect(r.decididos).toBe(3);
    expect(r.taxaDeAprovacao).toBeCloseTo(2 / 3);
  });

  it("sem decididos não inventa 0%", () => {
    expect(resumirOrcamentos([orc({ status: "enviado" })], agora).taxaDeAprovacao).toBeNull();
  });

});

describe("ordenarOrcamentos", () => {
  it("por valor, nos dois sentidos", () => {
    const l = [orc({ id: "a", total: 10 }), orc({ id: "b", total: 500 }), orc({ id: "c", total: 50 })];
    expect(ordenarOrcamentos(l, "valor", "desc").map((o) => o.id)).toEqual(["b", "c", "a"]);
    expect(ordenarOrcamentos(l, "valor", "asc").map((o) => o.id)).toEqual(["a", "c", "b"]);
  });

  it("sem validade fica no fim nos dois sentidos", () => {
    const l = [orc({ id: "sem", valido_ate: null }), orc({ id: "dez", valido_ate: "2026-12-30" }), orc({ id: "nov", valido_ate: "2026-11-30" })];
    expect(ordenarOrcamentos(l, "validade", "asc").map((o) => o.id)).toEqual(["nov", "dez", "sem"]);
    expect(ordenarOrcamentos(l, "validade", "desc").map((o) => o.id)).toEqual(["dez", "nov", "sem"]);
  });
});

describe("situação, contagem e busca", () => {
  it("rascunho com a data passada continua rascunho; enviado, expira", () => {
    expect(situacaoDe({ status: "rascunho", valido_ate: "2020-01-01" })).toBe("rascunho");
    expect(situacaoDe({ status: "enviado", valido_ate: "2020-01-01" })).toBe("expirado");
  });

  it("a contagem de cada aba é a da lista que ela abre", () => {
    const l = [orc({ status: "rascunho" }), orc({ status: "enviado" }), orc({ status: "enviado", valido_ate: "2020-01-01" }), orc({ status: "aprovado" }), orc({ status: "recusado" })];
    const c = contarPorSituacao(l);
    for (const f of FILTROS_DE_ORCAMENTO) expect(c[f], f).toBe(l.filter((o) => passaNoFiltro(o, f)).length);
  });

  it("acha pelo número, por palavras fora de ordem e sem acento", () => {
    const o = orc({ numero: 142, titulo: "Locação do aparelho" });
    for (const t of ["142", "ORC-0142", "aparelho locacao", ""]) expect(casaComBusca(o, t), t).toBe(true);
    expect(casaComBusca(o, "locacao venda")).toBe(false);
  });
});

describe("telas guardam a visão na URL", () => {
  const limpo = (f: string) => readFileSync(f, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

  it("Orçamentos: a aba de situação mora na URL (busca e ordem saíram da tela, como na referência)", () => {
    const s = limpo("src/pages/Orcamentos.tsx");
    expect(s).toContain("useSearchParams");
    expect(s).toContain('"situacao"');
    expect(s).not.toMatch(/useState\(""\)/);
  });

  it("Atendimento: ?thread= e ?q=, com replace", () => {
    const s = limpo("src/pages/Atendimento.tsx");
    expect(s).toContain('parametros.get("thread")');
    expect(s).toContain('parametros.get("q")');
    expect(s).toContain("replace: true");
  });
});
