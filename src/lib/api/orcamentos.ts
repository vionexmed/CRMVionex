import { supabase } from "@/integrations/supabase/client";
import { TABLES } from "@/lib/constants";
import { buscarEmBlocos } from "@/lib/paginar";
import type { Database } from "@/integrations/supabase/types";
import type { Produto } from "@/lib/api/produtos";

export type Orcamento = Database["public"]["Tables"]["orcamentos"]["Row"];
export type OrcamentoItem = Database["public"]["Tables"]["orcamento_itens"]["Row"];
type OrcamentoInsert = Database["public"]["Tables"]["orcamentos"]["Insert"];
type OrcamentoUpdate = Database["public"]["Tables"]["orcamentos"]["Update"];

type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Company = Database["public"]["Tables"]["companies"]["Row"];

export type OrcamentoComRelacoes = Orcamento & {
  contact?: Contact | null;
  company?: Company | null;
  itens?: OrcamentoItem[] | null;
};

/** O item como a tela monta, antes de existir no banco. */
export type ItemNovo = {
  produto_id: string | null;
  nome: string;
  descricao?: string | null;
  unidade: string;
  preco_unit: number;
  quantidade: number;
  desconto: number;
};

/*
  A ARITMÉTICA MORA EM `orcamento-calculo.ts`, e é reexportada daqui.

  Ela estava neste arquivo, e o custo apareceu no teste: importar este módulo
  arrasta o cliente do Supabase, que exige `localStorage` e não carrega no
  ambiente de teste. A conta que produz o número que o cliente aprova era a
  única parte NÃO testável do fluxo.

  A reexportação existe para os call sites não precisarem saber da separação --
  quem já importava daqui continua funcionando.
*/
export { totalDoItem, totaisDoOrcamento, novoToken } from "@/lib/orcamento-calculo";
import { novoToken } from "@/lib/orcamento-calculo";

/** O que a tela precisa para montar um item a partir do catálogo. */
export function itemDeProduto(p: Produto): ItemNovo {
  return {
    produto_id: p.id,
    // CÓPIA, e é o ponto do modelo: o item guarda o que foi ofertado. Ler
    // `produtos.preco` na hora de exibir faria orçamento aprovado mudar de
    // valor quando alguém corrigisse o catálogo.
    nome: p.nome,
    descricao: p.descricao,
    unidade: p.unidade,
    preco_unit: Number(p.preco),
    quantidade: 1,
    desconto: 0,
  };
}

/** Prefixo de `decidido_por` quando foi a equipe, e não o cliente, quem marcou a resposta. */
export const REGISTRADO_POR = "Registrado por ";

const SELECT_COM_RELACOES = `
  *,
  contact:contacts!orcamentos_contact_id_fkey(*),
  company:companies!orcamentos_company_id_fkey(*),
  itens:orcamento_itens(*)
`;

export const orcamentosApi = {
  /**
   * A listagem, com contato, empresa e itens.
   *
   * O embed é nomeado pela FK (`orcamentos_contact_id_fkey`) porque o CLAUDE.md
   * registra o custo de errar isso: um embed que o PostgREST não consegue
   * atravessar falha com PGRST200, e a tela gira em três tentativas com backoff
   * antes de devolver o usuário para a lista sem erro nenhum na cara.
   *
   * `owner_id` NÃO entra em embed: ele aponta para `auth.users`, schema que o
   * PostgREST não expõe. O responsável se resolve no cliente com `useMembers()`,
   * como `Deals.tsx` já faz.
   */
  list: async (orgId: string): Promise<OrcamentoComRelacoes[]> =>
    (await buscarEmBlocos((de, ate) => supabase
      .from(TABLES.ORCAMENTOS)
      .select(SELECT_COM_RELACOES)
      .eq("org_id", orgId)
      .order("numero", { ascending: false })
      .order("ordem", { referencedTable: "itens" })
      .range(de, ate))) as unknown as OrcamentoComRelacoes[],

  /** Os de um negócio, para a seção no detalhe dele. */
  doNegocio: async (dealId: string): Promise<OrcamentoComRelacoes[]> => {
    const { data, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .select(SELECT_COM_RELACOES)
      .eq("deal_id", dealId)
      .order("numero", { ascending: false })
      .order("ordem", { referencedTable: "itens" });
    if (error) throw error;
    return (data ?? []) as unknown as OrcamentoComRelacoes[];
  },

  /**
   * Cria o orçamento e os itens.
   *
   * Duas escritas, e o PostgREST NÃO expõe transação -- o mesmo limite que o
   * CLAUDE.md registra na exclusão de contato. Se os itens falharem, o
   * orçamento fica sem linha nenhuma; por isso o cabeçalho vem primeiro e a
   * falha dos itens apaga o cabeçalho, em vez de deixar um orçamento vazio na
   * lista com número gasto.
   */
  criar: async (
    orcamento: Omit<OrcamentoInsert, "token" | "numero"> & { numero?: number },
    itens: ItemNovo[],
  ): Promise<Orcamento> => {
    const { data: criado, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .insert({ ...orcamento, token: novoToken() })
      .select()
      .single();
    if (error) throw error;

    if (itens.length > 0) {
      const { error: erroItens } = await supabase.from(TABLES.ORCAMENTO_ITENS).insert(
        itens.map((i, ordem) => ({ ...i, orcamento_id: criado.id, ordem })),
      );
      if (erroItens) {
        await supabase.from(TABLES.ORCAMENTOS).delete().eq("id", criado.id);
        throw erroItens;
      }
    }

    return criado;
  },

  atualizar: async (id: string, patch: OrcamentoUpdate): Promise<Orcamento> => {
    const { data, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  /**
   * Grava o orçamento editado. A condição `decidido_em is null` impede mudar, por baixo, o
   * que o cliente aprovou enquanto o formulário estava aberto.
   */
  editar: async (id: string, patch: OrcamentoUpdate, itens: ItemNovo[]): Promise<void> => {
    const { data, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", id)
      .is("decidido_em", null)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("O orçamento já foi respondido ou não existe mais.");
    await orcamentosApi.trocarItens(id, itens);
  },

  /**
   * Troca os itens inteiros: o editor entrega a lista final, e não um diff.
   *
   * Os novos entram ANTES de os antigos saírem. Na ordem contrária, uma falha no meio
   * deixava o orçamento sem item nenhum -- com o link já na mão do cliente.
   */
  trocarItens: async (orcamentoId: string, itens: ItemNovo[]): Promise<void> => {
    const { data: antigos, error: erroLer } = await supabase
      .from(TABLES.ORCAMENTO_ITENS).select("id").eq("orcamento_id", orcamentoId);
    if (erroLer) throw erroLer;
    const { data: novos, error } = await supabase
      .from(TABLES.ORCAMENTO_ITENS)
      .insert(itens.map((i, ordem) => ({ ...i, orcamento_id: orcamentoId, ordem })))
      .select("id");
    if (error) throw error;

    if (!antigos?.length) return;
    const { error: erroApagar } = await supabase
      .from(TABLES.ORCAMENTO_ITENS).delete().in("id", antigos.map((i) => i.id));
    if (erroApagar) {
      await supabase.from(TABLES.ORCAMENTO_ITENS).delete().in("id", (novos ?? []).map((i) => i.id));
      throw erroApagar;
    }
  },

  /**
   * A resposta que chegou fora do link (telefone, WhatsApp). `decidido_por` diz QUEM
   * registrou: sem isso, "o cliente aprovou" e "o vendedor marcou" seriam iguais.
   *
   * A condição `decidido_em is null` vai na própria escrita: entre abrir o diálogo e
   * confirmar, o cliente pode ter respondido pelo link, e a resposta dele vale.
   */
  registrarResposta: async (
    o: Pick<Orcamento, "id" | "org_id" | "numero" | "contact_id" | "deal_id">,
    resposta: { decisao: "aprovado" | "recusado"; motivo: string | null; quem: string; userId: string | null },
  ): Promise<void> => {
    const agora = new Date().toISOString();
    const { data, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .update({
        status: resposta.decisao, decidido_em: agora, decidido_por: `${REGISTRADO_POR}${resposta.quem}`,
        motivo_recusa: resposta.motivo, updated_at: agora,
      })
      .eq("id", o.id)
      .is("decidido_em", null)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("O cliente já respondeu este orçamento pelo link.");

    // O mesmo registro que o link público grava. Falhar aqui não desfaz a resposta.
    if (!o.contact_id && !o.deal_id) return;
    const { error: erroHistorico } = await supabase.from(TABLES.ACTIVITIES).insert({
      org_id: o.org_id, contact_id: o.contact_id, deal_id: o.deal_id, user_id: resposta.userId, type: "orcamento",
      title: `Orçamento #${o.numero} ${resposta.decisao} (registrado por ${resposta.quem})`,
      body: resposta.motivo ? `Motivo: ${resposta.motivo}` : null, completed_at: agora,
    });
    if (erroHistorico) console.error("Resposta gravada, mas fora do histórico", erroHistorico);
  },

  /** Só o que a EQUIPE registrou: a resposta dada pelo cliente no link não se desfaz. */
  desfazerResposta: async (o: Pick<Orcamento, "id" | "enviado_em">): Promise<void> => {
    const { data, error } = await supabase
      .from(TABLES.ORCAMENTOS)
      .update({
        status: o.enviado_em ? "enviado" : "rascunho", decidido_em: null, decidido_por: null, motivo_recusa: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", o.id)
      .like("decidido_por", `${REGISTRADO_POR}%`)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Esta resposta foi dada pelo cliente.");
  },

  /** Os itens vão com ele (ON DELETE CASCADE). Linha barrada pela RLS não vira erro: conferir. */
  excluir: async (id: string): Promise<void> => {
    const { data, error } = await supabase.from(TABLES.ORCAMENTOS).delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Você não pode excluir este orçamento.");
  },
};
