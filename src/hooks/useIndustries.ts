import { useOrganizacao } from "@/hooks/queries/useOrganizacao";

export const DEFAULT_INDUSTRIES = [
  "Clínica", "Hospital", "Fisioterapia", "Ortopedia", "Medicina esportiva",
  "Reabilitação", "Estética", "Veterinária", "Diagnóstico por imagem", "Distribuidor",
  "Ensino e pesquisa", "Outro",
];

/** Os segmentos de empresa que a organização usa; sem lista própria, os de fábrica. */
export function useIndustries() {
  const { data, isPending } = useOrganizacao();
  const salvos = data?.settings.industries;
  return { industries: Array.isArray(salvos) && salvos.length > 0 ? (salvos as string[]) : DEFAULT_INDUSTRIES, loading: isPending };
}
