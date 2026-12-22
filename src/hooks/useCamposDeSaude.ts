import { useOrganizacao } from "@/hooks/queries/useOrganizacao";

/** Se a empresa usa os campos da área de saúde (pacientes por mês, equipamento atual…). */
export function useCamposDeSaude() {
  return useOrganizacao().data?.settings.campos_de_saude === true;
}
