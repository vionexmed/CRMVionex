import { useOrganizacao } from "@/hooks/queries/useOrganizacao";

export const DEFAULT_INDUSTRIES = [
  "Serviços", "Comércio", "Indústria", "Tecnologia", "Saúde", "Educação", "Imobiliário",
  "Construção", "Alimentação", "Finanças", "Agronegócio", "Outro",
];

/** Os segmentos de empresa que a organização usa; sem lista própria, os de fábrica. */
export function useIndustries() {
  const { data, isPending } = useOrganizacao();
  const salvos = data?.settings.industries;
  return { industries: Array.isArray(salvos) && salvos.length > 0 ? (salvos as string[]) : DEFAULT_INDUSTRIES, loading: isPending };
}
