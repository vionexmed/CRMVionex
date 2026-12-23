/** O que a equipe monta antes de mandar: opcionais, opções de escolha e a parte que só existe no link. */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { lerPagamento } from "@/lib/api/orcamentos";
import { totaisDoOrcamento } from "@/lib/orcamento-calculo";
import { comUmaOpcaoMarcada, itemLivre, paraCalculo, paraEdicao, paraGravar, problemaNosItens, type ItemEmEdicao } from "@/lib/orcamento-itens";
import { noLinkDe, paraGravarNoLink, problemasNoLink } from "@/lib/orcamento-no-link";

const item = (nome: string, preco: number, mais: Partial<ItemEmEdicao> = {}): ItemEmEdicao => ({ ...itemLivre(), nome, preco_unit: preco, ...mais });

describe("itens com escolha", () => {
  it("entre as opções, uma e só uma vem marcada, também depois de apagar a marcada", () => {
    const a = item("Básico", 100, { tipo: "alternativa", escolhido: false }), b = item("Completo", 250, { tipo: "alternativa", escolhido: false });
    const marcados = (l: ItemEmEdicao[]) => l.filter((i) => i.escolhido).map((i) => i.nome);
    expect(marcados(comUmaOpcaoMarcada([a, b]))).toEqual(["Básico"]);
    const trocada = comUmaOpcaoMarcada([a, b], b.chave);
    expect(marcados(trocada)).toEqual(["Completo"]);
    expect(marcados(comUmaOpcaoMarcada(trocada.filter((i) => i.chave !== b.chave)))).toEqual(["Básico"]);
  });

  it("o total conta o que já vem marcado", () => {
    const itens = [item("Instalação", 100), item("Garantia", 40, { tipo: "opcional", escolhido: false }), item("Treinamento", 60, { tipo: "opcional" })];
    expect(totaisDoOrcamento(itens.map(paraCalculo)).total).toBe(160);
  });

  it("uma opção de escolha sozinha não passa, e o item antigo segue como incluído", () => {
    expect(problemaNosItens([item("Básico", 100, { tipo: "alternativa" })])).toMatch(/única opção/);
    const antigo = paraEdicao({ produto_id: null, nome: "Visita", unidade: "un", preco_unit: 10, quantidade: 1, desconto: 0 });
    expect(paraGravar(antigo)).toMatchObject({ tipo: "incluido", escolhido: true, descricao: null });
  });
});

describe("no link do cliente", () => {
  const vazio = noLinkDe(null);
  it("vai e volta igual, e o que não é pagamento vira vazio", () => {
    const v = { mensagem: " Oi ", pedir_assinatura: true, pix: true, entrada: "30", endereco: "https://pagar.exemplo.com/1" };
    expect(noLinkDe(paraGravarNoLink(v))).toEqual({ ...v, mensagem: "Oi" });
    expect(lerPagamento("lixo")).toEqual({ pix: false, entrada: null, link: null });
    expect(paraGravarNoLink({ ...vazio, entrada: "30" }).pagamento.entrada).toBeNull();
  });
  it("recusa entrada fora de 1 a 99 e endereço que não é https", () => {
    expect(problemasNoLink({ ...vazio, pix: true, entrada: "0" }).entrada).toBeTruthy();
    expect(problemasNoLink({ ...vazio, endereco: "http://pagar.com" }).endereco).toBeTruthy();
    expect(problemasNoLink({ ...vazio, endereco: "javascript:alert(1)" }).endereco).toBeTruthy();
    expect(Object.values(problemasNoLink(vazio)).some(Boolean)).toBe(false);
  });
});
