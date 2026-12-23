import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { agenteApi } from "@/lib/api/agente";

export const chaveDasConversas = ["agente", "conversas"] as const;
export const chaveDaConversa = (id: string) => ["agente", "conversa", id] as const;

export function useConversas(ligado: boolean) {
  const { orgId } = useOrg();
  return useQuery({ queryKey: [...chaveDasConversas, orgId], enabled: ligado && !!orgId, queryFn: () => agenteApi.conversas(orgId!) });
}

/** Quanto se espera por uma resposta que está sendo escrita noutra aba, ou depois de recarregar a página. */
const AINDA_VEM = 3 * 60_000;
export const faltaResposta = (ultima: { quem: string; created_at: string } | undefined) =>
  ultima?.quem === "pessoa" && Date.now() - Date.parse(ultima.created_at) < AINDA_VEM;

export function useMensagens(id: string, nova: boolean, respondendo: boolean) {
  return useQuery({
    queryKey: chaveDaConversa(id), enabled: !nova && !respondendo, staleTime: 60_000, queryFn: () => agenteApi.mensagens(id),
    refetchInterval: (q) => (faltaResposta(q.state.data?.at(-1)) ? 3000 : false),
  });
}
