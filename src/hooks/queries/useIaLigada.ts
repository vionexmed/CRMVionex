import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { iaLigada } from "@/lib/api/assistente";

/** A empresa tem a IA no plano? `undefined` enquanto não se sabe: serve à tela que é só da IA. */
export function useIaNoPlano(): boolean | undefined {
  const { orgId } = useOrg();
  const { data, isError } = useQuery({ queryKey: ["ia-ligada", orgId], enabled: !!orgId, staleTime: 5 * 60_000, queryFn: () => iaLigada(orgId!) });
  return orgId && !isError ? data : false;
}

/** Para quem só mostra ou esconde um botão: falso enquanto não se sabe. */
export const useIaLigada = () => useIaNoPlano() ?? false;
