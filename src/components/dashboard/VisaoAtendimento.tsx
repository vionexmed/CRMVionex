/** A aba "Atendimento" dos Relatórios, com os dados que o painel já tem (sdr_metrics, sdr_series, mensagens por hora). */
import { GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import { formatarNumero } from "@/lib/formato";
import { GraficoEvolucao } from "./GraficoEvolucao";
import { HorariosDeMensagem } from "./HorariosDeMensagem";
import { IndicadorDeMetrica, type DadosDoPainel } from "./dados-do-painel";
import { useMetaResposta } from "./useAtendimento";

export function VisaoAtendimento({ d }: { d: DadosDoPainel }) {
  const r = d.rotulos;
  const meta = useMetaResposta().data ?? null;
  const tempo = d.metrics?.tempoRespostaMin?.value ?? null;
  // `respostas` na série são as mensagens RECEBIDAS por dia.
  const pontos = (d.charts?.serie ?? []).filter((p) => p.dia.slice(0, 10) <= d.hoje).map((p) => ({ dia: p.dia, valor: p.respostas }));
  const anterior = d.serieAnterior && d.comparacao !== "nenhuma" ? d.serieAnterior.map((p) => p.respostas) : null;
  return (
    <>
      <GradeDeIndicadores>
        <IndicadorDeMetrica
          chave="tempoRespostaMin" d={d} extra={meta === null ? null : `meta ${formatarNumero(meta)} min`}
          tom={meta !== null && tempo !== null && tempo > meta ? "perigo" : undefined}
        />
        <IndicadorDeMetrica chave="aguardandoHumano" d={d} />
        <IndicadorDeMetrica chave="conversasIniciadas" d={d} />
        <IndicadorDeMetrica chave="taxaResposta" d={d} />
        <IndicadorDeMetrica chave="taxaEntrega" d={d} />
      </GradeDeIndicadores>
      <GradeDeRelatorio>
        <CartaoDeRelatorio titulo="Mensagens por dia" descricao="Recebidas no período" carregando={d.carregandoCharts} vazio={!d.charts && "Não foi possível carregar."}>
          <GraficoEvolucao
            titulo="Mensagens recebidas por dia"
            unidade={{ singular: "mensagem", plural: "mensagens" }}
            pontos={pontos} anterior={anterior}
            legendaAtual={r.legendaAtual} legendaAnterior={r.legendaAnterior} rotuloComparacao={r.nomeDaComparacao}
            projecao={null}
          />
        </CartaoDeRelatorio>
        <HorariosDeMensagem period={d.period} />
      </GradeDeRelatorio>
    </>
  );
}
