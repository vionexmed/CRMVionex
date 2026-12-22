import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AreaSeries } from "@/components/dashboard/svg/AreaSeries";
import { RankingEmBarras } from "@/components/dashboard/svg/RankingEmBarras";
import { Download, RefreshCw } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { SeloComPonto, type Tom } from "@/components/layout/ListaV1";
import { SortHeader, useOrdenacao } from "@/components/layout/SortHeader";
import { AbasSegmentadas, BarraDeMensagem, CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio, VazioDoBloco } from "@/components/reports/CartaoDeRelatorio";
import { CHART_COLORS, downloadCSV, fmt, type PeriodRange } from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMarketingData } from "@/hooks/useMarketingData";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarMoeda, formatarMoedaCurta, formatarNumero, formatarPercentual, pluralizar } from "@/lib/formato";
import {
  NOME_DA_PLATAFORMA, NOME_DA_SITUACAO, medidas, somar, type Campanha, type DadosDeMarketing, type Plataforma, type SituacaoDaCampanha,
} from "@/lib/marketing";
import { cn } from "@/lib/utils";

/** A cor segue a plataforma, em qualquer gráfico e com qualquer filtro. */
const COR: Record<Plataforma, string> = { meta: CHART_COLORS[0], google: CHART_COLORS[1] };
/** Etapas em ordem: uma cor só, do claro ao escuro (o tema escuro inverte). */
const ETAPAS = ["var(--stage-1)", "var(--stage-2)", "var(--stage-3)", "var(--stage-4)", "var(--stage-5)", "var(--stage-6)"];

type Fonte = "todas" | Plataforma;

const reais = (v: number | null) => (v === null ? "—" : formatarMoeda(v));
const porcento = (v: number | null) => (v === null ? "—" : formatarPercentual(v, 2));

/** O que os anúncios custaram e o que trouxeram. Só administradores chegam aqui (ver Reports). */
export function MarketingReport({ periodo }: { periodo: PeriodRange }) {
  const { data, isPending, isError, error, isFetching, refetch } = useMarketingData(periodo);

  if (isPending) return <LoadingState linhas={6} />;
  if (isError) return (
    <ErrorState titulo="Não foi possível carregar o marketing" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
  );
  return <Conteudo data={data} atualizando={isFetching} onAtualizar={() => void refetch()} />;
}

function Conteudo({ data, atualizando, onAtualizar }: { data: DadosDeMarketing; atualizando: boolean; onAtualizar: () => void }) {
  const [fonte, setFonte] = useState<Fonte>("todas");
  const campanhas = useMemo(() => data.campanhas.filter((c) => fonte === "todas" || c.plataforma === fonte), [data.campanhas, fonte]);
  const totais = useMemo(() => somar(campanhas), [campanhas]);
  const m = medidas(totais);
  const plataformas = (["meta", "google"] as const).filter((p) => (fonte === "todas" ? p === "meta" || data.temGoogle : p === fonte));
  const temCampanhas = data.campanhas.length > 0;
  const porMes = data.eixo.porMes;

  return (
    <div className="min-w-0 space-y-4">
      {data.temGoogle && (
        <AbasSegmentadas rotulo="Plataforma de anúncio" valor={fonte} onChange={(v) => setFonte(v as Fonte)} abas={[
          { valor: "todas", rotulo: "Todas" }, { valor: "meta", rotulo: NOME_DA_PLATAFORMA.meta }, { valor: "google", rotulo: NOME_DA_PLATAFORMA.google },
        ]} />
      )}

      {temCampanhas ? (
        <GradeDeIndicadores>
          <CartaoDeIndicador rotulo="Investido" valor={fmt(totais.investido)} subtexto={`${campanhas.length} ${pluralizar(campanhas.length, "campanha")}`} />
          <CartaoDeIndicador rotulo="Leads dos anúncios" valor={formatarNumero(Math.round(totais.leads))} subtexto="Informados pela plataforma" />
          <CartaoDeIndicador rotulo="Custo por lead" valor={reais(m.custoPorLead)} subtexto="Investido por lead" />
          <CartaoDeIndicador rotulo="Cliques" valor={formatarNumero(totais.cliques)} subtexto={`CTR de ${porcento(m.ctr)} · ${reais(m.custoPorClique)} por clique`} />
          {/* Só o Google mede receita. Sem medida não há cartão: R$ 0 diria que nada vendeu. */}
          {m.retorno !== null
            ? <CartaoDeIndicador rotulo="Receita atribuída" valor={fmt(totais.receita)} subtexto={`${formatarNumero(Math.round(m.retorno * 100) / 100)}× o investido`} />
            : <CartaoDeIndicador rotulo="Impressões" valor={formatarNumero(totais.impressoes)} subtexto={`${reais(m.custoPorMil)} por mil`} />}
        </GradeDeIndicadores>
      ) : (
        <BarraDeMensagem acao={<Button asChild variant="ghost" size="sm"><Link to="/settings/integrations">Conectar</Link></Button>}>
          Conecte o Meta Ads para ver aqui o investimento, os cliques e o custo por lead de cada campanha.
        </BarraDeMensagem>
      )}

      <GradeDeRelatorio>
        {temCampanhas && (
          <CartaoDeRelatorio titulo={porMes ? "Investimento por mês" : "Investimento por dia"} descricao="Em reais, por plataforma">
            <AreaSeries
              titulo="Investimento em anúncios no período"
              formatar={formatarMoeda} formatarEixo={formatarMoedaCurta}
              rotulos={data.eixo.rotulos}
              series={plataformas.map((p) => ({ nome: NOME_DA_PLATAFORMA[p], cor: COR[p], pontos: data.investido[p], preencher: plataformas.length === 1 }))}
            />
          </CartaoDeRelatorio>
        )}
        {temCampanhas && <DoSiteAVenda data={data} />}

        <CartaoDeRelatorio titulo={porMes ? "Leads por mês" : "Leads por dia"} descricao="Contatos criados no CRM, de qualquer origem">
          <AreaSeries titulo="Leads criados no período" formatar={formatarNumero} rotulos={data.eixo.rotulos}
            series={[{ nome: "Leads", cor: CHART_COLORS[0], pontos: data.leads, preencher: true }]} />
        </CartaoDeRelatorio>
        <CartaoDeRelatorio titulo="Origem dos leads" descricao="Por onde cada contato chegou">
          {data.origens.length > 0 ? <RankingEmBarras itens={data.origens} parte /> : <VazioDoBloco>Nenhum lead no período.</VazioDoBloco>}
        </CartaoDeRelatorio>
        {!temCampanhas && <DoSiteAVenda data={data} className="lg:col-span-2" />}
      </GradeDeRelatorio>

      {temCampanhas && (
        <TabelaDeCampanhas campanhas={campanhas} variasPlataformas={data.temGoogle && fonte === "todas"} atualizando={atualizando} onAtualizar={onAtualizar} />
      )}
    </div>
  );
}

function DoSiteAVenda({ data, className }: { data: DadosDeMarketing; className?: string }) {
  return (
    <CartaoDeRelatorio titulo="Do lead à venda" descricao="Quantos de cada houve no período" className={className}>
      <RankingEmBarras itens={data.funil} cores={ETAPAS} />
    </CartaoDeRelatorio>
  );
}

/* ── Campanhas ─────────────────────────────────────────────────────────────── */

const TOM: Record<SituacaoDaCampanha, Tom> = { ativa: "sucesso", pausada: "neutro", problema: "perigo", analise: "atencao", encerrada: "neutro" };
const POUCAS = 10;

type Coluna = "nome" | "investido" | "leads" | "custoPorLead" | "cliques" | "ctr" | "impressoes";
const valorDaColuna = (c: Campanha, coluna: Coluna): string | number | null =>
  coluna === "nome" ? c.nome : coluna === "custoPorLead" || coluna === "ctr" ? medidas(c)[coluna] : c[coluna];

function TabelaDeCampanhas({ campanhas, variasPlataformas, atualizando, onAtualizar }: {
  campanhas: Campanha[]; variasPlataformas: boolean; atualizando: boolean; onAtualizar: () => void;
}) {
  const { sortKey, sortDir, toggleSort } = useOrdenacao<Coluna>("investido", "desc");
  const [todas, setTodas] = useState(false);
  const ordenadas = useMemo(() => [...campanhas].sort((a, b) => {
    const [x, y] = [valorDaColuna(a, sortKey), valorDaColuna(b, sortKey)];
    // Sem medida vai para o fim nos dois sentidos: "—" não é o menor custo por lead.
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    const ordem = typeof x === "string" ? x.localeCompare(String(y), "pt-BR") : x - Number(y);
    return sortDir === "asc" ? ordem : -ordem;
  }), [campanhas, sortKey, sortDir]);
  const visiveis = todas ? ordenadas : ordenadas.slice(0, POUCAS);

  const cabecalho = (rotulo: string, campo: Coluna) => (
    <SortHeader rotulo={rotulo} campo={campo} sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
  );
  const exportar = () => downloadCSV(ordenadas.map((c) => {
    const m = medidas(c);
    return {
      Campanha: c.nome, Plataforma: NOME_DA_PLATAFORMA[c.plataforma], Situação: NOME_DA_SITUACAO[c.situacao],
      Investido: c.investido, Leads: c.leads, "Custo por lead": m.custoPorLead, Cliques: c.cliques, "CTR (%)": m.ctr,
      "Custo por clique": m.custoPorClique, Impressões: c.impressoes, "Custo por mil": m.custoPorMil, Receita: c.receita || null,
    };
  }), "campanhas");

  return (
    <CartaoDeRelatorio
      titulo="Campanhas" descricao="As que estão ativas ou tiveram resultado no período" rente
      acoes={<div className="vx-nao-imprime flex gap-2">
        <Button variant="outline" size="sm" onClick={onAtualizar} disabled={atualizando}>
          <RefreshCw aria-hidden="true" className={cn(atualizando && "animate-spin")} />Atualizar
        </Button>
        <Button variant="outline" size="sm" onClick={exportar} disabled={campanhas.length === 0}><Download aria-hidden="true" />Exportar CSV</Button>
      </div>}
    >
      {campanhas.length === 0 ? (
        <div className="px-[var(--respiro)] pb-[var(--respiro)]"><VazioDoBloco>Nenhuma campanha com resultado no período.</VazioDoBloco></div>
      ) : (
        <>
          <div className="vx-table rounded-none border-0 shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{cabecalho("Campanha", "nome")}</TableHead>
                  <TableHead className="hidden w-32 md:table-cell">Situação</TableHead>
                  <TableHead className="w-28 text-right">{cabecalho("Investido", "investido")}</TableHead>
                  <TableHead className="w-20 text-right">{cabecalho("Leads", "leads")}</TableHead>
                  <TableHead className="hidden w-32 text-right sm:table-cell">{cabecalho("Custo por lead", "custoPorLead")}</TableHead>
                  <TableHead className="hidden w-24 text-right lg:table-cell">{cabecalho("Cliques", "cliques")}</TableHead>
                  <TableHead className="hidden w-20 text-right lg:table-cell">{cabecalho("CTR", "ctr")}</TableHead>
                  <TableHead className="hidden w-28 text-right xl:table-cell">{cabecalho("Impressões", "impressoes")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visiveis.map((c) => {
                  const m = medidas(c);
                  const apoio = [variasPlataformas && NOME_DA_PLATAFORMA[c.plataforma], c.canal].filter(Boolean).join(" · ");
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="max-w-0">
                        <p className="truncate font-semibold" title={c.nome}>{c.nome}</p>
                        {apoio && <p className="truncate text-xs text-muted-foreground">{apoio}</p>}
                      </TableCell>
                      <TableCell className="hidden md:table-cell"><SeloComPonto tom={TOM[c.situacao]}>{NOME_DA_SITUACAO[c.situacao]}</SeloComPonto></TableCell>
                      <TableCell className="whitespace-nowrap text-right font-semibold">{fmt(c.investido)}</TableCell>
                      <TableCell className="text-right">{formatarNumero(Math.round(c.leads))}</TableCell>
                      <TableCell className="hidden whitespace-nowrap text-right sm:table-cell">{reais(m.custoPorLead)}</TableCell>
                      <TableCell className="hidden text-right lg:table-cell">{formatarNumero(c.cliques)}</TableCell>
                      <TableCell className="hidden text-right lg:table-cell">{porcento(m.ctr)}</TableCell>
                      <TableCell className="hidden text-right xl:table-cell">{formatarNumero(c.impressoes)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {ordenadas.length > POUCAS && (
            <div className="vx-nao-imprime border-t border-border p-2 text-center">
              <Button variant="ghost" size="sm" onClick={() => setTodas((v) => !v)}>
                {todas ? "Mostrar menos" : `Ver todas as ${ordenadas.length} campanhas`}
              </Button>
            </div>
          )}
        </>
      )}
    </CartaoDeRelatorio>
  );
}
