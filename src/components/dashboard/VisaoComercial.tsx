/**
 * Visão "Comercial": como vai o período, o que espera ação, onde o funil perde, de onde os
 * leads vêm, quem fez o quê e o que se vende.
 *
 * Cada número aparece UMA vez. Antes a mesma contagem saía no indicador, numa grade de
 * dezesseis números e em três gráficos por pessoa.
 */
import { CartaoDeRelatorio, GradeDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import { GradeDeIndicadores } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { useMetricasDeProdutos, useProdutos } from "@/hooks/queries/useProdutos";
import { useSdrMetricLeads } from "@/hooks/useSdrMetricLeads";
import type { MetricKey } from "@/hooks/useSdrMetrics";
import type { PontoSerie } from "@/hooks/useSdrCharts";
import { formatarNumero } from "@/lib/formato";
import { GraficoEvolucao } from "./GraficoEvolucao";
import { ListaDaMetrica } from "./ListaDaMetrica";
import { Pendencias } from "./PainelLateral";
import { GraficoCanais, GraficoFunil, TabelaDePessoas } from "./SdrCharts";
import { IndicadorDeMetrica, tileDe, type DadosDoPainel } from "./dados-do-painel";
import { COPY, PREVIA } from "./metric-drilldown-copy";
import { RankingEmBarras } from "./svg/RankingEmBarras";

/** Os indicadores, na ordem da tela. */
export const INDICADORES_COMERCIAIS: MetricKey[] = ["leadsRecebidos", "abordagens", "taxaResposta", "oportunidades", "vendasSdr"];

/**
 * As métricas que o banco conta por dia. As outras, escolhidas, mostram quem está por trás do
 * número: `respostas` da série conta MENSAGENS, e pôr essa linha sob a taxa seria outro número.
 */
const SERIE: Partial<Record<MetricKey, { coluna: keyof Omit<PontoSerie, "dia">; singular: string; plural: string }>> = {
  leadsRecebidos: { coluna: "leads", singular: "lead", plural: "leads" },
  abordagens: { coluna: "abordagens", singular: "abordagem", plural: "abordagens" },
};

const FALHOU = "Não foi possível carregar.";

export function VisaoComercial({ d, metrica, onMetrica, textoOportunidades }: {
  d: DadosDoPainel;
  metrica: MetricKey;
  onMetrica: (k: MetricKey) => void;
  textoOportunidades: string | null;
}) {
  const extras: Partial<Record<MetricKey, string | null>> = {
    oportunidades: textoOportunidades,
    abordagens: d.pessoasAbordadas === null ? null : `${formatarNumero(d.pessoasAbordadas)} pessoas`,
  };
  return (
    <>
      <GradeDeIndicadores>
        {INDICADORES_COMERCIAIS.map((k) => (
          <IndicadorDeMetrica key={k} chave={k} d={d} extra={extras[k]} selecionado={k === metrica} onClick={() => onMetrica(k)} />
        ))}
      </GradeDeIndicadores>
      <GradeDeRelatorio>
        <MetricaEscolhida d={d} metrica={metrica} />
        <Pendencias aguardando={d.metrics?.aguardandoHumano?.value ?? null} carregandoMetricas={d.carregando} />
      </GradeDeRelatorio>
      <GradeDeRelatorio>
        <GraficoFunil dados={d.charts?.funil} carregando={d.carregandoCharts} />
        <GraficoCanais dados={d.charts?.canais} carregando={d.carregandoCharts} />
      </GradeDeRelatorio>
      <GradeDeRelatorio>
        <TabelaDePessoas dados={d.charts?.pessoas ?? undefined} carregando={d.carregandoCharts} />
        <ProdutosMaisVendidos />
      </GradeDeRelatorio>
    </>
  );
}

function MetricaEscolhida({ d, metrica }: { d: DadosDoPainel; metrica: MetricKey }) {
  const { label, drilldown } = tileDe(metrica);
  const serie = SERIE[metrica];
  const lista = useSdrMetricLeads(drilldown ?? "leadsRecebidos", d.period, PREVIA, !serie && !!drilldown);
  const verLista = drilldown && <Button variant="outline" size="sm" onClick={() => d.abrirLista(drilldown)}>Ver lista</Button>;

  if (serie) {
    const r = d.rotulos;
    return (
      <CartaoDeRelatorio titulo={`${label} por dia`} acoes={verLista} carregando={d.carregandoCharts} vazio={!d.charts && FALHOU}>
        <GraficoEvolucao
          titulo={`${label} por dia`}
          unidade={{ singular: serie.singular, plural: serie.plural }}
          pontos={(d.charts?.serie ?? []).filter((p) => p.dia.slice(0, 10) <= d.hoje).map((p) => ({ dia: p.dia, valor: p[serie.coluna] }))}
          anterior={d.serieAnterior && d.comparacao !== "nenhuma" ? d.serieAnterior.map((p) => p[serie.coluna]) : null}
          legendaAtual={r.legendaAtual} legendaAnterior={r.legendaAnterior} rotuloComparacao={r.nomeDaComparacao}
          projecao={r.emAndamento && r.diasNoPeriodo ? { diasNoPeriodo: r.diasNoPeriodo, nomeDoPeriodo: r.nomeDoPeriodo } : null}
        />
      </CartaoDeRelatorio>
    );
  }
  if (drilldown) {
    return (
      <CartaoDeRelatorio titulo={COPY[drilldown].titulo} descricao={COPY[drilldown].nota ? `No período, ${COPY[drilldown].nota}` : "No período"} acoes={verLista}>
        <div className="-mx-2"><ListaDaMetrica consulta={lista} metric={drilldown} limite={PREVIA} /></div>
      </CartaoDeRelatorio>
    );
  }
  const porPessoa = (d.charts?.pessoas ?? []).filter((p) => p.vendas > 0).sort((a, b) => b.vendas - a.vendas).map((p) => ({ nome: p.pessoa, valor: p.vendas }));
  return (
    <CartaoDeRelatorio titulo={`${label} por pessoa`} descricao="No período" carregando={d.carregandoCharts} vazio={!d.charts?.pessoas ? FALHOU : porPessoa.length === 0 && "Nenhuma venda no período."}>
      <RankingEmBarras itens={porPessoa} parte />
    </CartaoDeRelatorio>
  );
}

function ProdutosMaisVendidos() {
  const { data: metricas, isLoading, isError } = useMetricasDeProdutos();
  // O ranking só tem nome com o catálogo na mão: um sem o outro mostraria "Produto".
  const { data: produtos, isLoading: carregandoNomes } = useProdutos();
  const nomes = new Map((produtos ?? []).map((p) => [p.id, p.nome]));
  const itens = (metricas?.por_produto ?? [])
    .filter((p) => p.vendas_mes > 0)
    .sort((a, b) => b.vendas_mes - a.vendas_mes)
    .slice(0, 5)
    .map((p) => ({ nome: nomes.get(p.produto_id) ?? "Produto excluído", valor: p.vendas_mes }));
  return (
    <CartaoDeRelatorio
      titulo="Produtos mais vendidos" descricao="Orçamentos aprovados neste mês" carregando={isLoading || carregandoNomes}
      vazio={isError ? FALHOU : itens.length === 0 && "Nenhum orçamento aprovado neste mês."}
    >
      <RankingEmBarras itens={itens} unidade={["venda", "vendas"]} />
    </CartaoDeRelatorio>
  );
}
