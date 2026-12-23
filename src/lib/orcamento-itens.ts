/** Os itens de um orçamento ou modelo enquanto se edita: o que o formulário guarda e o que vai para o banco. */
import type { ItemNovo } from "@/lib/api/orcamentos";
import type { TipoDeItem } from "@/lib/orcamento-calculo";

/** O item enquanto se edita: campo vazio é `null`, e não um zero que a pessoa precisa apagar. */
export type ItemEmEdicao = {
  /** Identidade da linha na tela: remover a segunda não pode passar o texto dela para a terceira. */
  chave: number;
  produto_id: string | null;
  nome: string;
  descricao: string | null;
  unidade: string;
  preco_unit: number | null;
  quantidade: number | null;
  desconto: number | null;
  tipo: TipoDeItem;
  escolhido: boolean;
};

let proximaChave = 0;
type ItemGuardado = Omit<ItemNovo, "descricao" | "tipo"> & { descricao?: string | null; tipo?: string };

export const paraEdicao = (i: ItemGuardado): ItemEmEdicao => ({
  chave: ++proximaChave, produto_id: i.produto_id, nome: i.nome, descricao: i.descricao ?? null, unidade: i.unidade,
  preco_unit: Number(i.preco_unit), quantidade: Number(i.quantidade), desconto: Number(i.desconto) || null,
  tipo: (i.tipo as TipoDeItem) ?? "incluido", escolhido: i.escolhido !== false,
});

/** Para quem cobra algo que não está no catálogo. */
export const itemLivre = (): ItemEmEdicao => ({
  chave: ++proximaChave, produto_id: null, nome: "", descricao: null, unidade: "un", preco_unit: null, quantidade: 1, desconto: null, tipo: "incluido", escolhido: true,
});

export const paraCalculo = (i: ItemEmEdicao) => ({
  preco_unit: i.preco_unit ?? 0, quantidade: i.quantidade ?? 0, desconto: i.desconto ?? 0, escolhido: i.escolhido,
});

export const paraGravar = (i: ItemEmEdicao): Required<ItemNovo> => ({
  produto_id: i.produto_id, nome: i.nome.trim(), descricao: i.descricao?.trim() || null, unidade: i.unidade.trim() || "un", tipo: i.tipo, ...paraCalculo(i),
});

/** Das opções de escolha, sempre uma vem marcada: o total nunca aparece pela metade. */
export function comUmaOpcaoMarcada(itens: ItemEmEdicao[], marcar?: number): ItemEmEdicao[] {
  const opcoes = itens.filter((i) => i.tipo === "alternativa");
  const vale = opcoes.find((i) => i.chave === marcar) ?? opcoes.find((i) => i.escolhido) ?? opcoes[0];
  return itens.map((i) => (i.tipo === "alternativa" ? { ...i, escolhido: i === vale } : i.tipo === "incluido" ? { ...i, escolhido: true } : i));
}

/** O que impede de salvar, ou `null`. */
export function problemaNosItens(itens: ItemEmEdicao[]): string | null {
  if (itens.length === 0) return "Acrescente ao menos um item.";
  const semNome = itens.findIndex((i) => !i.nome.trim());
  if (semNome >= 0) return `O item ${semNome + 1} está sem nome.`;
  const semQuantidade = itens.findIndex((i) => !i.quantidade);
  if (semQuantidade >= 0) return `Informe a quantidade de “${itens[semQuantidade].nome.trim()}”.`;
  const opcoes = itens.filter((i) => i.tipo === "alternativa");
  return opcoes.length === 1 ? `“${opcoes[0].nome.trim()}” é a única opção de escolha. Acrescente outra ou mude para incluído.` : null;
}
