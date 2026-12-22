import type { MetricDrilldownKey } from "@/hooks/useSdrMetricLeads";

/** Quantas linhas a lista no painel mostra, e quantas a gaveta busca. */
export const PREVIA = 5;
export const COMPLETO = 1000;

/** O nome da lista por trás de cada métrica, e o que ela diz quando está vazia. */
export const COPY: Record<MetricDrilldownKey, { titulo: string; vazio: string; nota?: string }> = {
  leadsRecebidos: { titulo: "Leads recebidos", vazio: "Nenhum lead no período." },
  abordagens: { titulo: "Abordagens", vazio: "Nenhuma abordagem no período.", nota: "mais recentes primeiro" },
  // Fora da ordem de data de propósito: numa taxa de resposta, o que gera ação é quem falta responder.
  taxaResposta: { titulo: "Abordados por WhatsApp", vazio: "Ninguém foi abordado por WhatsApp no período.", nota: "sem resposta primeiro" },
  oportunidades: { titulo: "Oportunidades", vazio: "Nenhuma oportunidade no período." },
};
