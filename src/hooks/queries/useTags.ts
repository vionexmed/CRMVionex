import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { contactsKeys } from "@/hooks/queries/useContacts";
import { dealsKeys } from "@/hooks/queries/useDeals";
import { useOrg } from "@/hooks/useOrg";
import { tagsApi } from "@/lib/api/tags";

const tagsKey = (orgId: string) => ["tags", orgId] as const;

export function useTags() {
  const { orgId } = useOrg();
  return useQuery({ queryKey: tagsKey(orgId ?? ""), enabled: !!orgId, staleTime: 60_000, queryFn: () => tagsApi.listar(orgId!) });
}

/** Sob a chave de contatos: o que mexe num contato (a automação, outra pessoa) atualiza a ficha aberta. */
export function useTagsDoContato(contactId: string) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...contactsKeys.all(orgId ?? ""), "tags", contactId], enabled: !!orgId, queryFn: () => tagsApi.doContato(contactId),
  });
}

/** Tudo que muda tag passa por aqui: a lista, a ficha e o cartão do funil mostram a mesma coisa. */
export function useMudarTags() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (mudar: (orgId: string) => Promise<unknown>) => mudar(orgId!),
    onSettled: () => Promise.all([tagsKey(orgId!), contactsKeys.all(orgId!), dealsKeys.all(orgId!)]
      .map((queryKey) => cache.invalidateQueries({ queryKey }))),
  });
}
