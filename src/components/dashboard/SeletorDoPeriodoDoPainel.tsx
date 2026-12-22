/**
 * O período do painel, mais "Comparar com". Sem datas livres: as funções SQL do painel
 * conhecem períodos nomeados, e um intervalo qualquer não tem como ser calculado por elas.
 */
import { Escolha, GrupoDeEscolhas, SeletorDePeriodo } from "@/components/padrao";
import { SDR_PERIOD_LABELS, type SdrPeriod, type SdrComparacao } from "@/hooks/useSdrMetrics";

export function SeletorDoPeriodoDoPainel({
  periodo, periodos, onPeriodo, comparacao, comparacoes, rotuloDaComparacao, onComparacao, intervalo,
}: {
  periodo: SdrPeriod;
  periodos: SdrPeriod[];
  onPeriodo: (p: SdrPeriod) => void;
  comparacao: SdrComparacao;
  comparacoes: SdrComparacao[];
  rotuloDaComparacao: (c: SdrComparacao) => string;
  onComparacao: (c: SdrComparacao) => void;
  /** "1–22 out" etc.; nulo em "Todo o período". */
  intervalo: string | null;
}) {
  return (
    <SeletorDePeriodo
      rotulo="Período do painel"
      valor={periodo}
      opcoes={periodos.map((p) => ({ valor: p, rotulo: SDR_PERIOD_LABELS[p] }))}
      onChange={onPeriodo}
      intervalo={intervalo}
    >
      {(fechar) => (
        <GrupoDeEscolhas rotulo="Comparar com" titulo="Comparar com">
          {comparacoes.map((c) => (
            <Escolha key={c} marcada={c === comparacao} onClick={() => { onComparacao(c); fechar(); }}>{rotuloDaComparacao(c)}</Escolha>
          ))}
        </GrupoDeEscolhas>
      )}
    </SeletorDePeriodo>
  );
}
