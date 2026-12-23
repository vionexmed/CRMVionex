import { useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { marcaDeSettings, marcaGuardada, type MarcaGuardada } from "@/lib/marca-da-empresa";

/** Nome e marca da empresa de quem está usando. Enquanto o banco não responde, os da última vez. */
export function useMarca(): MarcaGuardada & { lida: boolean } {
  const { user } = useAuth();
  const { data } = useOrganizacao();
  const antes = useMemo(() => marcaGuardada(user?.id), [user?.id]);
  return useMemo(() => (data ? { nome: data.nome.trim(), marca: marcaDeSettings(data.settings), lida: true } : { ...antes, lida: false }), [data, antes]);
}
