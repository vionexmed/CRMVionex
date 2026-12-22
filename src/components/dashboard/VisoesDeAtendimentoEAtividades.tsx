/**
 * Visões "Atendimento" e "Atividades" do painel, com os dados que ele já tem (sdr_metrics,
 * sdr_series, mensagens por hora, atividades).
 */
import { CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarNumero } from "@/lib/formato";
import { ATIVIDADE_ROTULO, type ActivityType } from "@/lib/atividade-tipos";
import { useNavigate } from "react-router-dom";
import { GraficoEvolucao } from "./GraficoEvolucao";
import { HorariosDeMensagem, Pendencias } from "./PainelLateral";
import { RankingEmBarras } from "./svg/RankingEmBarras";
import { IndicadorDeMetrica, type DadosDoPainel } from "./dados-do-painel";
import { useMetaResposta } from "./useAtendimento";
import { useAtividadesAtrasadas } from "./usePendencias";
import { useAtividadesConcluidas, useAtividadesParaHoje } from "./useAtividadesDoPainel";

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

export function VisaoAtividades({ d }: { d: DadosDoPainel }) {
  const navigate = useNavigate();
  const atrasadas = useAtividadesAtrasadas();
  const hoje = useAtividadesParaHoje();
  const concluidas = useAtividadesConcluidas(d.period);

  const numero = (carregando: boolean, n: number | undefined) =>
    carregando ? <Skeleton className="h-6 w-20" /> : n === undefined ? "—" : formatarNumero(n);
  const porTipo = concluidas.data?.porTipo
    ? (Object.entries(concluidas.data.porTipo) as [ActivityType, number][])
        .sort((a, b) => b[1] - a[1])
        .map(([t, n]) => ({ nome: ATIVIDADE_ROTULO[t], valor: n }))
    : [];

  return (
    <>
      <GradeDeIndicadores>
        <CartaoDeIndicador rotulo="Atrasadas" valor={numero(atrasadas.isLoading, atrasadas.data?.total)} subtexto="prazo vencido" tom={atrasadas.data?.total ? "perigo" : undefined} onClick={() => navigate("/activities?prazo=atrasadas")} />
        <CartaoDeIndicador rotulo="Para hoje" valor={numero(hoje.isLoading, hoje.data)} subtexto="ainda abertas" onClick={() => navigate("/activities?prazo=hoje")} />
        <CartaoDeIndicador rotulo="Concluídas" valor={numero(concluidas.isLoading, concluidas.data?.total)} subtexto="no período" onClick={() => navigate("/activities?prazo=concluidas")} />
        <IndicadorDeMetrica chave="reunioes" d={d} />
        <IndicadorDeMetrica chave="abordagens" d={d} />
      </GradeDeIndicadores>
      <GradeDeRelatorio>
        <CartaoDeRelatorio
          titulo="Concluídas por tipo" descricao="No período" carregando={concluidas.isLoading}
          vazio={concluidas.isError ? "Não foi possível carregar." : porTipo.length === 0 && "Nenhuma atividade concluída no período."}
        >
          <RankingEmBarras itens={porTipo} parte />
        </CartaoDeRelatorio>
        <Pendencias aguardando={d.metrics?.aguardandoHumano?.value ?? null} carregandoMetricas={d.carregando} />
      </GradeDeRelatorio>
    </>
  );
}
