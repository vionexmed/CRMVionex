import { filtrosPorPalavra, todasAsPalavrasEm } from "@/lib/api/busca";
import { supabase } from "@/integrations/supabase/client";
import { TABLES, DEFAULT_PAGE_SIZE } from "@/lib/constants";
import type { Database } from "@/integrations/supabase/types";
import { buscarEmBlocos } from "@/lib/paginar";
import { chaveDoDia, lerData } from "@/lib/formato";
import { COLUNA_DA_ORDEM, SENTIDO_PADRAO, type OrdemDoFunil, type Sentido } from "@/lib/ordem-de-negocios";

type Deal = Database["public"]["Tables"]["deals"]["Row"];
export type DealInsert = Database["public"]["Tables"]["deals"]["Insert"];
export type DealUpdate = Database["public"]["Tables"]["deals"]["Update"];
type DealStatus = Database["public"]["Enums"]["deal_status"];
type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Company = Database["public"]["Tables"]["companies"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/** Atividade do negócio, no formato reduzido que a listagem embute. */
export type AtividadeDoNegocio = {
  id: string;
  type: Database["public"]["Enums"]["activity_type"];
  title: string | null;
  body: string | null;
  due_date: string | null;
  completed_at: string | null;
  created_at: string | null;
};

export type DealWithRelations = Deal & {
  contact?: (Contact & { contact_tags?: { tag_id: string }[] }) | null;
  company?: Company | null;
  owner?: Profile | null;
  /** Só na listagem: para o card mostrar última interação e próxima ação. */
  atividades?: AtividadeDoNegocio[] | null;
};

export interface DealListParams {
  /** Pass for List view — omit to fetch all (Kanban/Forecast) */
  page?: number;
  pageSize?: number;
  ownerId?: string;
  stageIds?: string[];
  minValue?: number;
  maxValue?: number;
  closeDateFrom?: string;
  closeDateTo?: string;
  /** Criado a partir desta data ("AAAA-MM-DD"): o chip "Intervalo". */
  criadoDesde?: string;
  /** Título, pessoa ou empresa: o mesmo que o quadro procura no cliente (`casaComBusca`). */
  busca?: string;
  /** Etapas do funil escolhido. Negócio sem etapa entra junto: senão não apareceria em lugar nenhum. */
  etapasDoFunil?: string[];
  /** A ordem do menu "Exibir" e dos cabeçalhos da lista. Ausente: os mais recentes. */
  ordem?: OrdemDoFunil;
  sentido?: Sentido;
}

export interface DealListResult {
  data: DealWithRelations[];
  count: number;
}

/**
 * O que muda na linha ao ganhar, perder ou reabrir.
 *
 * Fechar grava o dia do fechamento: aberto, `close_date` é a PREVISÃO, e sem isto a
 * venda contava no mês previsto. O gatilho `deals_marca_conclusao` faz o mesmo para quem
 * não passa por aqui. Reabrir limpa essa data (era o dia em que fechou, e viraria uma
 * previsão vencida) e o motivo da perda.
 */
function mudancaDeSituacao(status: DealStatus, lossReasonId?: string | null, lossReasonNote?: string | null): DealUpdate {
  if (status === "open") return { status, close_date: null, loss_reason_id: null, loss_reason: null };
  const payload: DealUpdate = { status, close_date: chaveDoDia(new Date()) };
  if (status === "lost") {
    payload.loss_reason_id = lossReasonId ?? null;
    payload.loss_reason = lossReasonNote ?? null;
  }
  return payload;
}

/**
 * O PostgREST não filtra o negócio por coluna da pessoa ou da empresa dentro de um `or`,
 * então as duas são resolvidas antes, em ids. Cem de cada bastam para uma busca, e mais
 * que isso não cabe na URL.
 */
async function montarFiltroDaBusca(orgId: string, busca: string): Promise<string> {
  let pessoas = supabase.from("contacts").select("id").eq("org_id", orgId);
  for (const f of filtrosPorPalavra(["first_name", "last_name", "email"], busca, "phone")) pessoas = pessoas.or(f);
  let empresas = supabase.from("companies").select("id").eq("org_id", orgId);
  for (const f of filtrosPorPalavra(["name"], busca)) empresas = empresas.or(f);
  const [p, e] = await Promise.all([pessoas.limit(100), empresas.limit(100)]);
  if (p.error) throw p.error;
  if (e.error) throw e.error;
  const partes = [todasAsPalavrasEm("title", busca)];
  if (p.data.length > 0) partes.push(`contact_id.in.(${p.data.map((c) => c.id).join(",")})`);
  if (e.data.length > 0) partes.push(`company_id.in.(${e.data.map((c) => c.id).join(",")})`);
  return partes.join(",");
}

/** A RLS não dá erro quando recusa: apaga zero linhas e responde sucesso. */
const SO_ADMIN_EXCLUI = "Só administradores podem excluir negócios.";

export const dealsApi = {
  list: async (orgId: string, params: DealListParams = {}): Promise<DealListResult> => {
    const {
      page,
      pageSize = DEFAULT_PAGE_SIZE,
      ownerId,
      stageIds,
      minValue,
      maxValue,
      closeDateFrom,
      closeDateTo,
      criadoDesde,
      busca,
      ordem = "recentes",
      sentido = SENTIDO_PADRAO[ordem],
      etapasDoFunil,
    } = params;
    const filtroDaBusca = busca?.trim() ? await montarFiltroDaBusca(orgId, busca) : null;

    const montar = () => {
      let query = supabase
        .from(TABLES.DEALS)
        .select(
          // As atividades entram aqui para o card do kanban mostrar a última
          // interação e a próxima ação.
          //
          // Havia um `.eq("notas.type","note")` filtrando só notas, e era erro meu:
          // ligação, reunião e e-mail ficavam de fora, quando são justamente o que
          // responde "o que aconteceu com esse cliente".
          //
          // SEM `.limit()`, e é escolha consciente. `referencedTable` existe em
          // order/limit no supabase-js 2.99.1, mas não há um único uso no projeto e
          // não há como testar isto contra o banco daqui -- e a falha seria
          // silenciosa, porque useDeals não trata isError: o kanban apareceria
          // vazio em vez de acusar. Com poucas atividades por negócio o payload é
          // irrelevante; se a base crescer, o caminho é uma RPC devolvendo uma
          // linha por negócio, no padrão de sdr_metrics.
          //
          // O nome da constraint é explícito de propósito -- `activities` tem FK
          // para contacts, companies e organizations além de deals, e nomear evita
          // depender da desambiguação automática do PostgREST. Há teste conferindo
          // cada nome contra os tipos gerados (src/test/api/embed-com-fk.test.ts).
          "*, contact:contacts!deals_contact_id_fkey(*, contact_tags!contact_tags_contact_id_fkey(tag_id)), company:companies!deals_company_id_fkey(*), atividades:activities!activities_deal_id_fkey(id,type,title,body,due_date,completed_at,created_at)",
          { count: "exact" }
        )
        .eq("org_id", orgId);

      if (ownerId && ownerId !== "all") query = query.eq("owner_id", ownerId);
      if (stageIds?.length) query = query.in("stage_id", stageIds);
      if (minValue !== undefined) query = query.gte("value", minValue);
      if (maxValue !== undefined) query = query.lte("value", maxValue);
      if (closeDateFrom) query = query.gte("close_date", closeDateFrom);
      if (closeDateTo) query = query.lte("close_date", closeDateTo);
      // O começo do dia de quem usa: só a data seria meia-noite UTC, 21h do dia anterior aqui.
      if (criadoDesde) query = query.gte("created_at", lerData(criadoDesde).toISOString());
      if (etapasDoFunil?.length) query = query.or(`stage_id.in.(${etapasDoFunil.join(",")}),stage_id.is.null`);
      if (filtroDaBusca) query = query.or(filtroDaBusca);
      return query
        .order(COLUNA_DA_ORDEM[ordem], { ascending: sentido === "asc", nullsFirst: false })
        // Desempate estável: sem ele, empates mudam de página entre uma consulta e outra.
        .order("id", { ascending: true });
    };

    // A lista paginada pede uma página; quadro e previsão precisam de TODOS, e
    // em blocos: sem isso o PostgREST corta em 1000 e o negócio 1001 some do
    // quadro sem aviso.
    if (page === undefined) {
      const todos = await buscarEmBlocos<DealWithRelations>((de, ate) =>
        montar().range(de, ate) as unknown as PromiseLike<{ data: DealWithRelations[] | null; error: unknown }>);
      return { data: todos, count: todos.length };
    }

    const { data, error, count } = await montar().range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) throw error;
    return { data: (data ?? []) as DealWithRelations[], count: count ?? 0 };
  },

  /**
   * Lista leve para pickers (select de negócio em Atividades). Pagina em
   * blocos de 1000, no mesmo padrão de `contactsApi.listForPicker` -- o mesmo
   * teto silencioso do PostgREST vale aqui, e `useDeals({ pageSize: 1000 })`
   * já mordeu por isso.
   */
  listForPicker: async (
    orgId: string,
  ): Promise<Pick<Deal, "id" | "title" | "contact_id" | "company_id">[]> =>
    buscarEmBlocos((inicio, fim) =>
      supabase
        .from(TABLES.DEALS)
        .select("id, title, contact_id, company_id")
        .eq("org_id", orgId)
        .order("title", { ascending: true })
        .range(inicio, fim),
    ),

  create: async (deal: DealInsert): Promise<Deal> => {
    const { data, error } = await supabase.from(TABLES.DEALS).insert(deal).select().single();
    if (error) throw error;
    return data;
  },

  update: async (id: string, deal: DealUpdate): Promise<Deal> => {
    const { data, error } = await supabase.from(TABLES.DEALS).update(deal).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  updateStage: async (id: string, stageId: string): Promise<void> => {
    const { error } = await supabase.from(TABLES.DEALS).update({ stage_id: stageId }).eq("id", id);
    if (error) throw error;
  },

  /**
   * `lossReasonId` é a categoria do catálogo `loss_reasons`; `lossReasonNote`
   * é o texto livre, opcional, digitado no modal.
   *
   * Os dois NÃO são mais concatenados num campo só. Isso era o que fazia o
   * relatório de perdas agrupar por string inteira -- cada nota digitada virava
   * um grupo novo, e "por que perdemos?" não tinha resposta confiável. Agora
   * `loss_reason_id` carrega a categoria e `loss_reason` guarda só a nota.
   */
  updateStatus: async (
    id: string,
    status: DealStatus,
    lossReasonId?: string | null,
    lossReasonNote?: string | null,
  ): Promise<void> => {
    const { error } = await supabase.from(TABLES.DEALS)
      .update(mudancaDeSituacao(status, lossReasonId, lossReasonNote)).eq("id", id);
    if (error) throw error;
  },

  /**
   * Desfaz uma mudança de etapa ou de situação: devolve o negócio ao que ele era em `antes`.
   *
   * Não basta reabrir: aberto, `close_date` é a previsão, e ela tinha sido trocada pelo dia
   * do fechamento. Os gatilhos também mexeram em outras coisas, que voltam junto: a data em
   * que virou oportunidade, há quanto tempo está na etapa e o estágio da PESSOA (o banco só
   * sabe avançar o ciclo de vida, nunca voltar).
   */
  voltarAtras: async (antes: DealWithRelations): Promise<void> => {
    const { error } = await supabase.from(TABLES.DEALS).update({
      stage_id: antes.stage_id,
      status: antes.status,
      close_date: antes.close_date,
      loss_reason_id: antes.loss_reason_id,
      loss_reason: antes.loss_reason,
      // Só com a coluna na linha lida: num banco sem a migração, mandá-la daria 42703.
      ...("oportunidade_em" in antes ? { oportunidade_em: antes.oportunidade_em } : {}),
    }).eq("id", antes.id);
    if (error) throw error;
    // Em outra gravação: na primeira, o gatilho da troca de etapa a poria em "agora".
    if (antes.etapa_desde) {
      const { error: erroDaData } = await supabase.from(TABLES.DEALS).update({ etapa_desde: antes.etapa_desde }).eq("id", antes.id);
      if (erroDaData) throw erroDaData;
    }
    const estagio = antes.contact?.lifecycle_stage;
    if (antes.contact && estagio && !["customer", "disqualified"].includes(estagio)) {
      const { error: erroDoContato } = await supabase.from(TABLES.CONTACTS)
        .update({ lifecycle_stage: estagio, qualified_at: antes.contact.qualified_at, qualified_by: antes.contact.qualified_by })
        .eq("id", antes.contact.id).in("lifecycle_stage", ["opportunity", "customer"]).neq("lifecycle_stage", estagio);
      if (erroDoContato) throw erroDoContato;
    }
  },

  batchUpdateStatus: async (
    ids: string[], status: DealStatus, lossReasonId?: string | null, lossReasonNote?: string | null,
  ): Promise<void> => {
    const { error } = await supabase.from(TABLES.DEALS)
      .update(mudancaDeSituacao(status, lossReasonId, lossReasonNote)).in("id", ids);
    if (error) throw error;
  },

  /** Quantas atividades estão ligadas a estes negócios, para a confirmação dizer. */
  contarAtividadesDeVarios: async (ids: string[]): Promise<number> => {
    const { count, error } = await supabase
      .from("activities").select("id", { count: "exact", head: true }).in("deal_id", ids);
    if (error) throw error;
    return count ?? 0;
  },

  /**
   * As atividades vão antes: `activities.deal_id` não tem ON DELETE, e um único negócio
   * com histórico fazia o Postgres recusar o lote inteiro.
   */
  deleteMany: async (ids: string[]): Promise<void> => {
    const { error: eAtividades } = await supabase.from("activities").delete().in("deal_id", ids);
    if (eAtividades) throw eAtividades;
    const { data, error } = await supabase.from(TABLES.DEALS).delete().in("id", ids).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error(SO_ADMIN_EXCLUI);
  },

  /**
   * ATENÇÃO ao mexer no select: `owner` NÃO pode vir por embed.
   *
   * `deals.owner_id` referencia `auth.users(id)`, e não existe chave estrangeira
   * de `deals` para `profiles`. O PostgREST não atravessa `auth.users` (schema
   * não exposto), então `owner:profiles!deals_owner_id_fkey(*)` devolve PGRST200
   * — e como a dica de constraint existe de verdade (só aponta para outro lugar),
   * o erro não parece um erro de nome.
   *
   * Esse embed estava aqui e fazia a consulta falhar SEMPRE. Efeito na tela:
   * clicar num negócio girava ~7s (3 tentativas com backoff) e devolvia o
   * usuário para a lista, como se o clique não tivesse acontecido. O `list`
   * abaixo já resolvia o dono no cliente; só o detalhe ficou para trás.
   *
   * O responsável é resolvido em DealDetail com useMembers(), o mesmo join
   * cliente-side de Deals.tsx.
   */
  getById: async (id: string): Promise<DealWithRelations> => {
    const { data, error } = await supabase
      .from(TABLES.DEALS)
      .select(
        "*, contact:contacts!deals_contact_id_fkey(*), company:companies!deals_company_id_fkey(*)"
      )
      .eq("id", id)
      .maybeSingle(); // negócio inexistente → null, não erro
    if (error) throw error;
    // O embed de contact/company não é inferível pelo tipo gerado, então a forma
    // do retorno não se sobrepõe o bastante para um cast direto.
    return data as unknown as DealWithRelations;
  },

  /**
   * O que impede a exclusão deste negócio.
   *
   * `activities.deal_id` foi criado sem cláusula ON DELETE, então vale NO ACTION
   * e o Postgres recusa apagar o negócio. Já `emails.deal_id` e
   * `whatsapp_messages.deal_id` são ON DELETE SET NULL -- as mensagens
   * sobrevivem sem vínculo, e por isso não travam nada.
   *
   * Mesmo padrão da exclusão de contato: contar antes para a tela dizer o que
   * vai acontecer, em vez de deixar o banco recusar com "violates foreign key
   * constraint".
   */
  contarVinculos: async (id: string): Promise<{ atividades: number }> => {
    const { count, error } = await supabase
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("deal_id", id);
    if (error) throw error;
    return { atividades: count ?? 0 };
  },

  /**
   * Exclui o negócio e, quando `comVinculos`, as atividades dele.
   *
   * Sem transação: o PostgREST não expõe uma. As atividades vão primeiro, senão
   * o Postgres recusa. Se o passo do negócio falhar depois, sobra um negócio sem
   * histórico -- é o motivo de a tela pedir confirmação nomeando o que será
   * apagado.
   */
  delete: async (id: string, comVinculos = false): Promise<void> => {
    if (comVinculos) {
      const { error: eAct } = await supabase.from("activities").delete().eq("deal_id", id);
      if (eAct) throw eAct;
    }
    const { data, error } = await supabase.from(TABLES.DEALS).delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error(SO_ADMIN_EXCLUI);
  },
};
