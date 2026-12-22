/**
 * Os indicadores do painel: o que cada um mede e aonde leva. A tela só desenha; a conta é
 * do banco (`sdr_metrics`).
 *
 * Só entra métrica que o banco mede. Havia cinco sem fonte nenhuma (leads por Instagram,
 * Google e LinkedIn, qualificados pela IA, transferidos para humano), sempre em "—": ocupavam
 * um terço da tela para dizer que não existiam.
 */
import type { StatFormat } from "./formato-da-metrica";
import type { MetricKey } from "@/hooks/useSdrMetrics";
import type { MetricDrilldownKey } from "@/hooks/useSdrMetricLeads";

export type TileConfig = {
  key: MetricKey;
  label: string;
  format?: StatFormat;
  /** A tela com o assunto da métrica, para as que não têm lista própria. */
  href?: string;
  hint?: string;
  /** Fila do momento: não se compara com o período anterior. */
  noComparison?: boolean;
  /** Métrica com lista por trás do número. Ver useSdrMetricLeads. */
  drilldown?: MetricDrilldownKey;
};

export type Group = { title: string; tiles: TileConfig[] };

export const GROUPS: Group[] = [
  {
    title: "Entrada",
    tiles: [
      {
        key: "leadsRecebidos", label: "Leads recebidos", href: "/contacts?estagio=lead", drilldown: "leadsRecebidos",
        hint: "Contatos criados no período.",
      },
      {
        key: "leadsWhatsapp", label: "Leads por WhatsApp", href: "/contacts?estagio=lead",
        hint: "Leads criados no período que escreveram por WhatsApp.",
      },
    ],
  },
  {
    title: "Abordagem",
    tiles: [
      {
        key: "abordagens", label: "Abordagens", href: "/activities?prazo=concluidas", drilldown: "abordagens",
        hint: "Ligações e e-mails concluídos, e-mails enviados pelo CRM e mensagens de WhatsApp aceitas pela Meta. Reunião não entra, porque é o resultado da abordagem. O que foi só agendado ou falhou não conta.",
      },
      {
        key: "taxaEntrega", label: "Taxa de entrega", format: "percent",
        hint: "Mensagens de WhatsApp entregues ou lidas sobre o total enviado.",
      },
      {
        key: "taxaResposta", label: "Taxa de resposta", format: "percent", drilldown: "taxaResposta",
        hint: "De quem foi abordado por WhatsApp no período, quantos responderam no período.",
      },
      {
        key: "conversasIniciadas", label: "Conversas", href: "/atendimento?canal=whatsapp",
        hint: "Contatos com pelo menos uma mensagem de WhatsApp no período.",
      },
    ],
  },
  {
    title: "Conversão",
    tiles: [
      {
        key: "reunioes", label: "Reuniões", href: "/activities?tipo=meeting&prazo=concluidas",
        hint: "Reuniões concluídas no período, pela data da conclusão.",
      },
      {
        key: "oportunidades", label: "Oportunidades", href: "/deals", drilldown: "oportunidades",
        hint: "Negócios que saíram da etapa de entrada, na data em que saíram.",
      },
      {
        key: "vendasSdr", label: "Vendas", href: "/deals",
        hint: "Negócios ganhos com contato vinculado, pelo dia em que foram ganhos.",
      },
    ],
  },
  {
    title: "Operação",
    tiles: [
      {
        key: "tempoRespostaMin", label: "Tempo de resposta", format: "duration",
        hint: "Tempo médio entre a mensagem do lead no WhatsApp e a nossa primeira resposta. Quanto menor, melhor.",
      },
      {
        key: "aguardandoHumano", label: "Aguardando", href: "/contacts?estagio=lead", noComparison: true,
        hint: "Leads sem nenhuma abordagem até agora: nenhuma atividade, e-mail ou mensagem enviada. É a fila do momento, por isso não se compara com o período anterior.",
      },
    ],
  },
];
