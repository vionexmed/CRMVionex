/**
 * O que as três visões do painel compartilham: o pacote de dados já carregado
 * pela página e a montagem de um `CartaoDeIndicador` a partir de uma métrica.
 */
import { useNavigate } from "react-router-dom";
import { CartaoDeIndicador } from "@/components/padrao";
import { Skeleton } from "@/components/ui/skeleton";
import type { SdrPeriod, SdrComparacao, SdrMetrics, MetricKey } from "@/hooks/useSdrMetrics";
import type { SdrCharts } from "@/hooks/useSdrCharts";
import type { MetricDrilldownKey } from "@/hooks/useSdrMetricLeads";
import { formatValue, variation } from "./formato-da-metrica";
import type { RotulosDoPeriodo } from "./periodo-do-painel";
import { GROUPS } from "./indicadores";

export type DadosDoPainel = {
  period: SdrPeriod;
  comparacao: SdrComparacao;
  metrics: SdrMetrics["metrics"] | undefined;
  carregando: boolean;
  /** Pessoas distintas abordadas: toques e gente são coisas diferentes. */
  pessoasAbordadas: number | null;
  charts: SdrCharts | undefined;
  carregandoCharts: boolean;
  serieAnterior: SdrCharts["serie"] | undefined;
  rotulos: RotulosDoPeriodo;
  /** "AAAA-MM-DD" de hoje: corta os dias que ainda não vieram. */
  hoje: string;
  abrirLista: (m: MetricDrilldownKey) => void;
};

const TILES = GROUPS.flatMap((g) => g.tiles);

export const tileDe = (k: MetricKey) => TILES.find((t) => t.key === k)!;

/**
 * Indicador de uma métrica do `sdr_metrics`: valor, variação contra a comparação e dica.
 *
 * Clicado, abre quem está por trás do número ou, sem lista própria, a tela do assunto.
 */
export function IndicadorDeMetrica({ chave, d, extra, tom, selecionado, onClick }: {
  chave: MetricKey;
  d: DadosDoPainel;
  /** No lugar do "vs. novembro": o valor das oportunidades, a meta de resposta. */
  extra?: string | null;
  tom?: "perigo";
  selecionado?: boolean;
  onClick?: () => void;
}) {
  const navigate = useNavigate();
  const { drilldown, href, ...t } = tileDe(chave);
  const m = d.metrics?.[chave];
  const formato = t.format ?? "number";
  const v = t.noComparison ? null : variation(m?.value ?? null, m?.previous, formato);
  const mudou = v && `${v.valor > 0 ? "+" : ""}${v.valor}${v.unidade === "%" ? "%" : " p.p."}`;
  const abrir = onClick ?? (drilldown ? () => d.abrirLista(drilldown) : href ? () => navigate(href) : undefined);
  return (
    <CartaoDeIndicador
      rotulo={t.label}
      valor={d.carregando ? <Skeleton className="h-6 w-20" /> : m?.value == null ? "—" : formatValue(m.value, formato)}
      subtexto={
        [mudou && (extra ? mudou : `${mudou} vs. ${d.rotulos.comparacao}`), extra].filter(Boolean).join(" · ")
        || (t.noComparison ? "no momento" : m?.value == null && !d.carregando ? "sem dados no período" : "no período")
      }
      tom={tom} selecionado={selecionado} onClick={abrir} info={t.hint}
    />
  );
}
