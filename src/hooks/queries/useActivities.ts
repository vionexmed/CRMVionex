import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { activitiesApi } from "@/lib/api/activities";
import { useOrg } from "@/hooks/useOrg";
import type { Activity, ActivityInsert, ActivityUpdate } from "@/lib/api/activities";
import { invalidarPainel } from "@/lib/invalidar-painel";

/**
 * Mexer em atividade também invalida os NEGÓCIOS.
 *
 * A listagem de negócios embute as atividades para o card do kanban mostrar a
 * última interação. Invalidando só `["activities"]`, criar uma nota no detalhe do
 * negócio não atualizava o card -- ele só mudava depois de um refetch de deals
 * por outro motivo, e a pessoa achava que o registro não funcionou.
 *
 * `useDeleteDeal` já faz o caminho inverso (apagar negócio invalida atividades);
 * faltava o simétrico.
 */
export function invalidarAtividadeENegocios(
  qc: ReturnType<typeof useQueryClient>,
  orgId: string | null | undefined,
) {
  // O prefixo inteiro, e não só a chave da organização: a linha do tempo do negócio
  // mora em ["activities", "deal", id], que a chave da organização não alcança. Concluir
  // ou excluir ali gravava no banco e a tela continuava igual.
  qc.invalidateQueries({ queryKey: ["activities"] });
  qc.invalidateQueries({ queryKey: ["deals"] });
  // Reunião feita, ligação feita: o painel conta as duas.
  invalidarPainel(qc, orgId);
}

export const activitiesKeys = {
  all: (orgId: string) => ["activities", orgId] as const,
  byDeal: (dealId: string) => ["activities", "deal", dealId] as const,
};

export function useDealActivities(dealId: string | undefined) {
  return useQuery({
    queryKey: activitiesKeys.byDeal(dealId ?? ""),
    queryFn: () => activitiesApi.listByDeal(dealId!),
    enabled: !!dealId,
  });
}

export function useActivities(type?: Parameters<typeof activitiesApi.list>[1]) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: type
      ? ([...activitiesKeys.all(orgId ?? ""), type] as const)
      : activitiesKeys.all(orgId ?? ""),
    queryFn: () => activitiesApi.list(orgId!, type),
    enabled: !!orgId,
  });
}

export function useCreateActivity() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: (activity: ActivityInsert) => activitiesApi.create(activity),
    onSuccess: () => invalidarAtividadeENegocios(qc, orgId),
  });
}

/**
 * A mudança aparece na hora em toda lista de atividades aberta; se o banco recusar, volta.
 * Esperar a base inteira ser relida deixava a caixa de "concluir" marcada um segundo depois.
 */
export function useUpdateActivity() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: ({ id, activity }: { id: string; activity: ActivityUpdate }) =>
      activitiesApi.update(id, activity),
    onMutate: async ({ id, activity }) => {
      await qc.cancelQueries({ queryKey: ["activities"] });
      const antes = qc.getQueriesData<unknown>({ queryKey: ["activities"] });
      qc.setQueriesData<unknown>({ queryKey: ["activities"] }, (lista: unknown) =>
        Array.isArray(lista) ? (lista as Activity[]).map((a) => (a.id === id ? { ...a, ...activity } : a)) : lista);
      return { antes };
    },
    onError: (_erro, _mudanca, contexto) => {
      for (const [chave, dados] of contexto?.antes ?? []) qc.setQueryData(chave, dados);
    },
    onSettled: () => invalidarAtividadeENegocios(qc, orgId),
  });
}

/**
 * Várias de uma vez, com uma releitura só no fim. O PostgREST não tem transação e cada linha
 * tem o próprio valor (o adiamento parte do prazo DE CADA UMA), então são N gravações: a
 * resposta diz quais falharam, para a tela não esconder que as outras já foram.
 */
export function useUpdateActivities() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: async (mudancas: { id: string; activity: ActivityUpdate }[]) => {
      const res = await Promise.allSettled(mudancas.map((m) => activitiesApi.update(m.id, m.activity)));
      return res.flatMap((r, i) => (r.status === "rejected" ? [{ id: mudancas[i].id, erro: r.reason as unknown }] : []));
    },
    onSettled: () => invalidarAtividadeENegocios(qc, orgId),
  });
}

export function useDeleteActivities() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return useMutation({
    mutationFn: (ids: string[]) => activitiesApi.deleteMany(ids),
    onSuccess: () => invalidarAtividadeENegocios(qc, orgId),
  });
}
