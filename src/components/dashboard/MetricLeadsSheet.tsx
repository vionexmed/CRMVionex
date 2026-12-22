import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { SDR_PERIOD_LABELS, type SdrPeriod } from "@/hooks/useSdrMetrics";
import { resumoDrilldown, useSdrMetricLeads, type MetricDrilldownKey } from "@/hooks/useSdrMetricLeads";
import { formatarNumero } from "@/lib/formato";
import { ListaDaMetrica } from "./ListaDaMetrica";
import { COMPLETO, COPY } from "./metric-drilldown-copy";

/**
 * A lista completa por trás de um número do painel, sem sair dele: as telas de Contatos e de
 * Atividades não recortam pelo mesmo período, e o destino mostraria outra conta.
 */
export function MetricLeadsSheet({ metric, period, total, onClose }: {
  /** `null` = fechado. */
  metric: MetricDrilldownKey | null;
  period: SdrPeriod;
  /** O número do cartão, para dizer quanto dele a lista não mostra. */
  total: number | null;
  onClose: () => void;
}) {
  const atual = useEnquantoAberto(!!metric, metric) ?? "leadsRecebidos";
  const consulta = useSdrMetricLeads(atual, period, COMPLETO, !!metric);
  const linhas = consulta.data ?? [];
  const { textoResto, truncado, visivel } = resumoDrilldown({ metric: atual, total, linhas, limite: COMPLETO });

  return (
    <Sheet open={!!metric} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-md" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}>
        <SheetHeader>
          <SheetTitle>{COPY[atual].titulo}</SheetTitle>
          <SheetDescription>
            {[SDR_PERIOD_LABELS[period], consulta.data && (truncado ? `${formatarNumero(COMPLETO)} mais recentes` : formatarNumero(visivel)), COPY[atual].nota].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>
        {/* Antes da lista: quem conta as linhas precisa saber que falta alguma. */}
        {consulta.data && textoResto && <p className="text-xs text-muted-foreground">{textoResto}</p>}
        <div className="-mx-2"><ListaDaMetrica consulta={consulta} metric={atual} aoAbrir={onClose} /></div>
      </SheetContent>
    </Sheet>
  );
}
