import { useQuery, useMutation, useQueryClient, keepPreviousData, type QueryClient } from "@tanstack/react-query";
import { dealsApi } from "@/lib/api/deals";
import { useOrg } from "@/hooks/useOrg";
import type { DealInsert, DealUpdate, DealListParams, DealWithRelations } from "@/lib/api/deals";
import type { Database } from "@/integrations/supabase/types";
import { invalidarPainel } from "@/lib/invalidar-painel";

import { toast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";

type DealStatus = Database["public"]["Enums"]["deal_status"];

// Re-export so pages don't need to import from the api layer directly
export type { DealListParams, DealWithRelations };

export const dealsKeys = {
  all: (orgId: string) => ["deals", orgId] as const,
  list: (orgId: string, params: DealListParams) => ["deals", orgId, params] as const,
  detail: (id: string) => ["deals", "detail", id] as const,
};

/**
 * Lista leve p/ o seletor de negócio em Atividades — sem o teto de 1000 que
 * `useDeals({ pageSize: 1000 })` reproduzia (mesma armadilha do PostgREST
 * documentada para `useAllContacts`).
 */
export function useDealsPicker() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...dealsKeys.all(orgId ?? ""), "picker"] as const,
    queryFn: () => dealsApi.listForPicker(orgId!),
    enabled: !!orgId,
    staleTime: 5 * 60 * 1000,
  });
}

/** O negócio como ele veio na lista ou no quadro, para a página abrir desenhada enquanto lê o resto. */
function negocioDaLista(qc: QueryClient, id: string | undefined): DealWithRelations | undefined {
  for (const [, dados] of qc.getQueriesData<{ data?: DealWithRelations[] }>({ queryKey: ["deals"] })) {
    const achado = Array.isArray(dados?.data) ? dados.data.find((d) => d.id === id) : undefined;
    if (achado) return achado;
  }
}

export function useDeal(id: string | undefined) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: dealsKeys.detail(id ?? ""),
    queryFn: () => dealsApi.getById(id!),
    enabled: !!id,
    placeholderData: () => negocioDaLista(qc, id),
  });
}

export function useDeals(params: DealListParams = {}, opcoes: { enabled?: boolean } = {}) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: dealsKeys.list(orgId ?? "", params),
    queryFn: () => dealsApi.list(orgId!, params),
    // `enabled` deixa a tela desligar a consulta que a visão atual não usa.
    enabled: !!orgId && (opcoes.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

export function useCreateDeal() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: (deal: DealInsert) => dealsApi.create(deal),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      invalidarPainel(qc, orgId);
    },
  });
}

export function useUpdateDeal() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({ id, deal }: { id: string; deal: DealUpdate }) => dealsApi.update(id, deal),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      qc.invalidateQueries({ queryKey: dealsKeys.detail(id) });
      invalidarPainel(qc, orgId);
    },
  });
}

export function useUpdateDealStage() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({ id, stageId }: { id: string; stageId: string }) =>
      dealsApi.updateStage(id, stageId),
    onMutate: async ({ id, stageId }) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: dealsKeys.all(orgId ?? "") }),
        qc.cancelQueries({ queryKey: dealsKeys.detail(id) }),
      ]);
      const keys = qc
        .getQueryCache()
        .findAll({ queryKey: dealsKeys.all(orgId ?? "") });
      const snapshots: Array<{ key: readonly unknown[]; data: unknown }> = [];
      keys.forEach((q) => {
        // Só as listas `{ data, count }`. O seletor de negócios mora sob a mesma chave e é
        // um array: tratá-lo como lista lançava aqui, e mover um negócio falhava sempre que
        // a pessoa tinha passado antes por Atividades.
        const atual = q.state.data as { data?: unknown } | undefined;
        if (!Array.isArray(atual?.data)) return;
        snapshots.push({ key: q.queryKey, data: q.state.data });
        qc.setQueryData<{ data: DealWithRelations[]; count: number }>(q.queryKey, (old) =>
          old
            ? { ...old, data: old.data.map((d) => (d.id === id ? { ...d, stage_id: stageId } : d)) }
            : old
        );
      });
      // A página do negócio também: a trilha responde no clique, sem esperar a consulta.
      const ficha = qc.getQueryData<DealWithRelations | null>(dealsKeys.detail(id));
      if (ficha) {
        snapshots.push({ key: dealsKeys.detail(id), data: ficha });
        qc.setQueryData(dealsKeys.detail(id), { ...ficha, stage_id: stageId });
      }
      return { snapshots };
    },
    onError: (error, _vars, ctx) => {
      ctx?.snapshots?.forEach(({ key, data }) => qc.setQueryData(key, data));
      toast({
        title: "Não foi possível mudar a etapa",
        description: `O negócio voltou à etapa anterior. ${mensagemErro(error)}`,
        variant: "destructive",
      });
    },
    // Mudar de etapa cria oportunidade e fechar cria venda: o painel conta as duas.
    onSettled: (_data, _erro, { id }) => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      qc.invalidateQueries({ queryKey: dealsKeys.detail(id) });
      invalidarPainel(qc, orgId);
    },
  });
}

export function useUpdateDealStatus() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({
      id,
      status,
      lossReasonId,
      lossReasonNote,
    }: {
      id: string;
      status: DealStatus;
      /** Categoria do catálogo `loss_reasons`, quando `status` é "lost". */
      lossReasonId?: string | null;
      /** Texto livre opcional -- NÃO concatenado com a categoria (ver dealsApi.updateStatus). */
      lossReasonNote?: string | null;
    }) => dealsApi.updateStatus(id, status, lossReasonId, lossReasonNote),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      qc.invalidateQueries({ queryKey: dealsKeys.detail(id) });
      invalidarPainel(qc, orgId);
    },
  });
}

/** O "Desfazer" de etapa, ganho, perdido e reaberto, de um negócio ou de vários. */
export function useVoltarNegocios() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: (antes: DealWithRelations[]) => Promise.all(antes.map((d) => dealsApi.voltarAtras(d))),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["deals"] });
      qc.invalidateQueries({ queryKey: ["contacts"] });
      invalidarPainel(qc, orgId);
    },
  });
}

export function useBatchUpdateDeals() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({ ids, action, lossReasonId, lossReasonNote }: {
      ids: string[]; action: "won" | "lost" | "delete"; lossReasonId?: string | null; lossReasonNote?: string | null;
    }) => {
      if (action === "delete") return dealsApi.deleteMany(ids);
      return dealsApi.batchUpdateStatus(ids, action, lossReasonId, lossReasonNote);
    },
    onSuccess: (_data, { ids, action }) => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      if (action === "delete") {
        ids.forEach((id) => qc.removeQueries({ queryKey: dealsKeys.detail(id) }));
        qc.invalidateQueries({ queryKey: ["activities"] });
      } else {
        ids.forEach((id) => qc.invalidateQueries({ queryKey: dealsKeys.detail(id) }));
      }
      invalidarPainel(qc, orgId);
    },
  });
}

export function useDeleteDeal() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({ id, comVinculos }: { id: string; comVinculos?: boolean }) =>
      dealsApi.delete(id, comVinculos),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: dealsKeys.all(orgId ?? "") });
      qc.removeQueries({ queryKey: dealsKeys.detail(id) });
      // A exclusão em cascata apaga atividades: sem invalidar, a tela de
      // Atividades continuaria listando registro de negócio que não existe mais.
      qc.invalidateQueries({ queryKey: ["activities"] });
      // O painel conta contatos, negócios e atividades: qualquer um deles
      // mudando torna os números dele velhos.
      invalidarPainel(qc, orgId);
    },
  });
}

// Re-export types expected by pages/components
export type { DealInsert, DealUpdate };
