/**
 * Os blocos do painel com dado já agregado pelo banco (`sdr_funnel`, `sdr_by_channel`,
 * `sdr_by_owner`): nenhum agrupa linha no navegador.
 */
import { CartaoDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import { CelulaDeNumero } from "@/components/reports/CelulaDeNumero";
import { Iniciais } from "@/components/layout/ListaV1";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { EtapaFunil, FatiaCanal, LinhaPessoa } from "@/hooks/useSdrCharts";
import { formatarNumero } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { fraseDaPerda, maiorPerda } from "./funil";
import { RankingEmBarras } from "./svg/RankingEmBarras";

const FALHOU = "Não foi possível carregar.";

/** Uma cor só, do degrau claro ao escuro: etapa é ordem, não categoria. Classe inteira porque o Tailwind lê o código. */
const COR_DA_ETAPA = ["bg-stage-1", "bg-stage-2", "bg-stage-3", "bg-stage-4", "bg-stage-5", "bg-stage-6"];

type Bloco<T> = { dados: T[] | undefined; carregando: boolean };

/**
 * Coorte: dos contatos que ENTRARAM no período, até onde tinham chegado no fim dele. Não é a
 * foto de hoje, e a descrição diz isso.
 */
export function GraficoFunil({ dados, carregando }: Bloco<EtapaFunil>) {
  const topo = dados?.[0]?.total ?? 0;
  const perda = dados ? maiorPerda(dados) : null;
  return (
    <CartaoDeRelatorio
      titulo="Funil de conversão" descricao="Até onde chegou quem entrou no período"
      carregando={carregando} vazio={!dados ? FALHOU : topo === 0 && "Nenhum lead no período."}
    >
      <ol className="space-y-3">
        {(dados ?? []).map((etapa, i, todas) => {
          const antes = i > 0 ? todas[i - 1].total : 0;
          const passaram = antes > 0 ? Math.round((etapa.total / antes) * 100) : null;
          return (
            <li key={i} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm">
              <span className="truncate">{etapa.etapa}</span>
              <span className="h-6 overflow-hidden rounded bg-muted">
                <span className={cn("block h-full rounded", COR_DA_ETAPA[Math.min(i, COR_DA_ETAPA.length - 1)])} style={{ width: `${Math.max(1, (etapa.total / topo) * 100)}%` }} />
              </span>
              <span className="flex items-baseline justify-end gap-2 tabular-nums">
                <span className="font-semibold">{formatarNumero(etapa.total)}</span>
                <span className="w-9 text-right text-xs text-muted-foreground" title={passaram === null ? undefined : `${passaram}% de “${todas[i - 1].etapa}” chegaram aqui`}>
                  {passaram === null ? "" : `${passaram}%`}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {perda && <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Maior perda: <span className="font-semibold text-foreground">{fraseDaPerda(perda)}</span></p>}
    </CartaoDeRelatorio>
  );
}

/** Quantos canais aparecem; o resto vira "Outros". */
const CANAIS_NA_TELA = 6;

export function GraficoCanais({ dados, carregando }: Bloco<FatiaCanal>) {
  const total = (dados ?? []).reduce((s, d) => s + d.total, 0);
  const itens = (dados ?? []).slice(0, CANAIS_NA_TELA).map((d) => ({ nome: d.canal, valor: d.total }));
  const resto = (dados ?? []).slice(CANAIS_NA_TELA).reduce((s, d) => s + d.total, 0);
  if (resto > 0) itens.push({ nome: "Outros", valor: resto });
  const semOrigem = (dados ?? []).find((d) => d.canal === "Não informado")?.total ?? 0;
  return (
    <CartaoDeRelatorio
      titulo="Leads por canal" descricao="Por onde cada lead chegou"
      carregando={carregando} vazio={!dados ? FALHOU : total === 0 && "Nenhum lead no período."}
    >
      <RankingEmBarras itens={itens} parte />
      {total > 0 && semOrigem / total > 0.5 && (
        <p className="mt-4 text-xs text-muted-foreground">A maioria dos leads não tem origem gravada, então a divisão ainda não é confiável.</p>
      )}
    </CartaoDeRelatorio>
  );
}

const COLUNAS = [["leads", "Leads"], ["abordagens", "Abordagens"], ["reunioes", "Reuniões"], ["vendas", "Vendas"]] as const;

/**
 * Tabela, e não barras: quatro contagens por pessoa se comparam lendo a coluna. Todos veem,
 * porque os eventos que somam o número de cada um já estão à vista da equipe.
 */
export function TabelaDePessoas({ dados, carregando }: Bloco<LinhaPessoa>) {
  const linhas = (dados ?? [])
    .filter((d) => d.leads || d.abordagens || d.reunioes || d.vendas)
    .sort((a, b) => b.vendas - a.vendas || b.reunioes - a.reunioes || b.abordagens - a.abordagens || b.leads - a.leads);
  return (
    <CartaoDeRelatorio
      titulo="Desempenho por pessoa" descricao="No período" rente
      carregando={carregando} vazio={!dados ? FALHOU : linhas.length === 0 && "Ninguém teve movimento no período."}
    >
      <div className="vx-table rounded-none border-0 shadow-none">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pessoa</TableHead>
              {COLUNAS.map(([, rotulo]) => <TableHead key={rotulo} className="text-right">{rotulo}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((p, i) => (
              <TableRow key={i}>
                <TableCell>
                  <span className="flex items-center gap-2.5 whitespace-nowrap font-semibold">
                    <Iniciais nome={p.pessoa} tamanho="sm" />{p.pessoa}
                  </span>
                </TableCell>
                {COLUNAS.map(([k]) => <CelulaDeNumero key={k} valor={p[k]} />)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </CartaoDeRelatorio>
  );
}
