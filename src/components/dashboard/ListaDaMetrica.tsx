import { useNavigate } from "react-router-dom";
import { Iniciais, SeloComPonto } from "@/components/layout/ListaV1";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { useSdrMetricLeads, LinhaDrilldown, MetricDrilldownKey } from "@/hooks/useSdrMetricLeads";
import { LIFECYCLE_LABELS } from "@/lib/contact-options";
import { formatarDataHoraCurta, formatarMoeda } from "@/lib/formato";
import { CANAL } from "./canais";
import { COPY } from "./metric-drilldown-copy";

/** Quem está por trás do número. Cada linha abre a ficha do contato ou o negócio. */
export function ListaDaMetrica({ consulta, metric, limite, aoAbrir }: {
  consulta: ReturnType<typeof useSdrMetricLeads>;
  metric: MetricDrilldownKey;
  /** Mostra só as primeiras. */
  limite?: number;
  aoAbrir?: () => void;
}) {
  const navigate = useNavigate();
  const { data: linhas = [], isLoading, isError, refetch } = consulta;

  if (isLoading) return <div className="space-y-2" aria-label="Carregando a lista">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}</div>;
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-sm text-muted-foreground">
        Não foi possível carregar a lista.
        <Button variant="outline" size="sm" onClick={() => void refetch()}>Tentar de novo</Button>
      </div>
    );
  }
  if (linhas.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">{COPY[metric].vazio}</p>;

  const abrir = (l: LinhaDrilldown) => {
    aoAbrir?.();
    const voltar = window.location.pathname + window.location.search;
    if (l.tipo === "deal") navigate(`/deals/${l.id}`, { state: { voltar } });
    else navigate(`/contacts?id=${l.id}`);
  };

  return (
    <ul className="divide-y divide-border">
      {/* A chave é a posição: em abordagens cada linha é um evento, e a mesma pessoa se repete. */}
      {linhas.slice(0, limite).map((l, i) => (
        <li key={i}>
          <button
            type="button" disabled={!l.id} onClick={() => abrir(l)}
            className="flex min-h-row w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring enabled:hover:bg-surface-2"
          >
            <Iniciais nome={l.titulo} forma={l.tipo === "deal" ? "empresa" : "pessoa"} tamanho="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{l.titulo}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {[
                  l.canal && (CANAL[l.canal] ?? l.canal), l.conteudo, l.autor && `por ${l.autor}`, l.subtitulo,
                  l.detalhe && ((LIFECYCLE_LABELS as Record<string, string>)[l.detalhe] ?? l.detalhe),
                ].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
              {l.respondeu !== null
                ? <SeloComPonto tom={l.respondeu ? "sucesso" : "neutro"} variante="pilula">{l.respondeu ? "Respondeu" : "Sem resposta"}</SeloComPonto>
                : l.valor !== null ? <span className="text-sm font-semibold text-foreground">{formatarMoeda(l.valor)}</span>
                  : formatarDataHoraCurta(l.quando)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
