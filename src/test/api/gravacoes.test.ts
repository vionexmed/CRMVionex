/** As gravações em que uma ordem ou condição errada perde dado sem erro nenhum na tela. */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const banco = await vi.hoisted(async () => (await import("./banco-de-mentira")).bancoDeMentira());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: banco.from, rpc: vi.fn() } }));
import { orcamentosApi, type ItemNovo } from "@/lib/api/orcamentos";
import { companiesApi } from "@/lib/api/companies";
import { produtosApi } from "@/lib/api/produtos";
import { dealsApi } from "@/lib/api/deals";
import { contactsApi } from "@/lib/api/contacts";

const item: ItemNovo = { produto_id: null, nome: "Aparelho", unidade: "un", preco_unit: 10, quantidade: 1, desconto: 0 };
const falha = { error: { message: "caiu" } };

describe("orçamentos", () => {
  it("os itens novos entram antes de os antigos saírem", async () => {
    banco.responder({ data: [{ id: "velho" }] }, { data: [{ id: "novo" }] }, {});
    await orcamentosApi.trocarItens("o1", [item]);
    expect(banco.ordem()).toEqual(["orcamento_itens.select", "orcamento_itens.insert", "orcamento_itens.delete"]);
    expect(banco.passo(2, "in")).toEqual([["id", ["velho"]]]);
  });

  it("se os novos falham, os antigos ficam; se apagar falha, os novos saem", async () => {
    banco.responder({ data: [{ id: "velho" }] }, falha);
    await expect(orcamentosApi.trocarItens("o1", [item])).rejects.toMatchObject(falha.error);
    expect(banco.ordem()).not.toContain("orcamento_itens.delete");

    banco.responder({ data: [{ id: "velho" }] }, { data: [{ id: "novo" }] }, falha, {});
    await expect(orcamentosApi.trocarItens("o1", [item])).rejects.toMatchObject(falha.error);
    expect(banco.passo(3, "in")).toEqual([["id", ["novo"]]]);
  });

  it("editar e registrar resposta não passam por cima do que o cliente já respondeu", async () => {
    banco.responder({ data: [] });
    await expect(orcamentosApi.editar("o1", {}, [item])).rejects.toThrow(/já foi respondido/);
    expect(banco.passo(0, "is")).toEqual([["decidido_em", null]]);
    expect(banco.ordem()).toEqual(["orcamentos.update"]);

    banco.responder({ data: [] });
    await expect(orcamentosApi.registrarResposta({ id: "o1", org_id: "g", numero: 1, contact_id: "c", deal_id: null }, { decisao: "aprovado", motivo: null, quem: "Ana", userId: "u" })).rejects.toThrow(/já respondeu/);
    expect(banco.passo(0, "is")).toEqual([["decidido_em", null]]);
  });

  it("só se desfaz a resposta que a equipe registrou", async () => {
    banco.responder({ data: [{ id: "o1" }] });
    await orcamentosApi.desfazerResposta({ id: "o1", enviado_em: "2026-12-01" });
    expect(banco.passo(0, "like")).toEqual([["decidido_por", "Registrado por %"]]);
    expect(banco.passo(0, "update")[0][0]).toMatchObject({ status: "enviado", decidido_em: null });
  });
});

describe("exclusão recusada pela regra de acesso", () => {
  /** A RLS apaga zero linhas e responde sucesso: sem conferir, a tela diz "excluído" sobre o que ficou. */
  it("orçamento e produto avisam", async () => {
    banco.responder({ data: [] });
    await expect(orcamentosApi.excluir("o1")).rejects.toThrow();
    banco.responder({ data: [] });
    await expect(produtosApi.delete("p1")).rejects.toThrow();
  });

  it("empresas: desliga negócio e atividade antes, e conta as que saíram", async () => {
    banco.responder({}, {}, { data: [{ id: "a" }] });
    await expect(companiesApi.deleteMany(["a", "b"])).resolves.toBe(1);
    expect(banco.ordem()).toEqual(["deals.update", "activities.update", "companies.delete"]);
  });

  it("empresas: se desligar falha, nada é excluído", async () => {
    banco.responder(falha);
    await expect(companiesApi.deleteMany(["a"])).rejects.toMatchObject(falha.error);
    expect(banco.ordem()).toEqual(["deals.update"]);
  });
});

describe("excluir com histórico", () => {
  it("negócios: as atividades saem antes, porque elas barram a exclusão", async () => {
    banco.responder({}, { data: [{ id: "d1" }] });
    await dealsApi.deleteMany(["d1"]);
    expect(banco.ordem()).toEqual(["activities.delete", "deals.delete"]);
  });

  it("contatos: atividade do contato e dos negócios dele, depois os negócios, depois o contato", async () => {
    banco.responder({ data: [{ id: "d1" }] }, {}, {}, { data: [{ id: "c1" }] });
    await contactsApi.deleteMany(["c1"], true);
    expect(banco.ordem()).toEqual(["deals.select", "activities.delete", "deals.delete", "contacts.delete"]);
    expect(banco.passo(1, "or")).toEqual([["contact_id.in.(c1),deal_id.in.(d1)"]]);
  });

  it("zero linhas apagadas não vira 'excluído'", async () => {
    banco.responder({ data: [] });
    await expect(contactsApi.deleteMany(["c1"])).rejects.toThrow(/administradores/);
    banco.responder({ data: [] });
    await expect(dealsApi.delete("d1")).rejects.toThrow(/administradores/);
  });

  it("a ficha do negócio só oferece excluir a quem o banco deixa", () => {
    const src = readFileSync("src/pages/DealDetail.tsx", "utf8");
    expect(src).toMatch(/\{isAdmin && \([\s\S]{0,500}Excluir negócio/);
  });
});

describe("listas inteiras", () => {
  it("o catálogo passa das mil linhas", async () => {
    banco.responder({ data: Array.from({ length: 1000 }, (_, i) => ({ id: String(i) })) }, { data: [{ id: "último" }] });
    expect(await produtosApi.list("g")).toHaveLength(1001);
    expect([banco.passo(0, "range"), banco.passo(1, "range")]).toEqual([[[0, 999]], [[1000, 1999]]]);
  });
});
