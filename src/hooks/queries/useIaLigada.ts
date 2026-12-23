import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { iaLigada } from "@/lib/api/assistente";

/** A empresa tem a IA no plano? Falso enquanto não se sabe. */
export function useIaLigada(): boolean {
  const { orgId } = useOrg();
  const { data } = useQuery({ queryKey: ["ia-ligada", orgId], enabled: !!orgId, staleTime: 5 * 60_000, queryFn: () => iaLigada(orgId!) });
  return data ?? false;
}
