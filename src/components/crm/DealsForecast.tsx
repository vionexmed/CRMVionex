import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LineChart } from "@/components/icones";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { BarraDeMensagem, CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { useUpdateDeal } from "@/hooks/queries/useDeals";
import { useAcao } from "@/hooks/useAcao";
import type { DealWithRelations } from "@/lib/api/deals";
import type { Database } from "@/integrations/supabase/types";
import { formatarData, formatarMoeda, formatarMoedaInteira, pluralizar } from "@/lib/formato";
import {
  FAIXAS_PREVISAO, calcularPrevisao, chanceDoNegocio, previsaoVencida, totaisDaPrevisao, type MesDePrevisao,
} from "@/lib/previsao";
import { cn, indexarPorId } from "@/lib/utils";

type Stage = Database["public"]["Tables"]["pipeline_stages"]["Row"];

const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Quanto deve entrar, e quando: o que está em aberto, por mês e pela chance de fechar.
 *
 * É a única tela de previsão. Havia outra em Relatórios, com os mesmos números em outros
 * nomes; o que só ela tinha (os meses lado a lado e a troca da chance) está aqui.
 */
export function DealsForecast({ deals, stages }: {
  /** Já filtrados, em aberto e na ordem escolhida em "Exibir". */
  deals: DealWithRelations[];
  stages: Stage[];
}) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const agir = useAcao();
  const { mutateAsync: atualizar } = useUpdateDeal();

  const porEtapa = useMemo(() => indexarPorId(stages), [stages]);
  const meses = useMemo(() => calcularPrevisao(deals, { chance: (d) => chanceDoNegocio(d, porEtapa) }), [deals, porEtapa]);
  const totais = useMemo(() => totaisDaPrevisao(meses), [meses]);
  const vencidos = deals.filter((d) => previsaoVencida(d.close_date)).length;

  if (deals.length === 0) {
    return (
      <Card>
        <EmptyState icone={LineChart} titulo="Nenhum negócio em aberto"
          descricao="A previsão soma os negócios abertos do funil pelo mês em que devem fechar." />
      </Card>
    );
  }

  const trocarChance = (d: DealWithRelations, chance: number) =>
    agir(() => atualizar({ id: d.id, deal: { probability: chance } }), { ok: "Chance atualizada", erro: "Não deu para atualizar a chance" });

  return (
    <div className="space-y-4">
      <GradeDeIndicadores>
        {FAIXAS_PREVISAO.map((faixa) => (
          <CartaoDeIndicador key={faixa.chave} rotulo={faixa.rotulo} valor={formatarMoedaInteira(totais[faixa.chave])} subtexto={`Chance de ${faixa.minimo}% ou mais`} />
        ))}
        <CartaoDeIndicador rotulo="Valor em aberto" valor={formatarMoedaInteira(totais.pipeline)} subtexto={`${deals.length} ${pluralizar(deals.length, "negócio")}`} />
      </GradeDeIndicadores>

      {vencidos > 0 && (
        <BarraDeMensagem tom="atencao">
          {vencidos === 1 ? "Um negócio já passou" : `${vencidos} negócios já passaram`} da data prevista e{" "}
          {vencidos === 1 ? "conta" : "contam"} no mês atual. Abra e escolha outra data para acertar a previsão.
        </BarraDeMensagem>
      )}

      {meses.length > 1 && <PorMes meses={meses} />}

      {meses.map((mes) => (
        <Card key={mes.chave} className="overflow-hidden">
          <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-x-4 gap-y-1 space-y-0">
            <CardTitle>{maiuscula(mes.rotulo)}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {mes.negocios.length} {pluralizar(mes.negocios.length, "negócio")},{" "}
              <span className="font-semibold tabular-nums text-foreground">{formatarMoedaInteira(mes.pipeline)}</span>
            </p>
          </CardHeader>
          <div className="vx-table rounded-none border-0 shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Negócio</TableHead>
                  <TableHead className="hidden w-[20%] md:table-cell">Etapa</TableHead>
                  <TableHead className="hidden w-32 sm:table-cell">Fechamento</TableHead>
                  <TableHead className="w-28">Chance</TableHead>
                  <TableHead className="w-36 text-right max-sm:w-28">Valor</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mes.negocios.map((d) => {
                  const etapa = d.stage_id ? porEtapa.get(d.stage_id) : undefined;
                  const vencida = previsaoVencida(d.close_date);
                  return (
                    <TableRow key={d.id} className="cursor-pointer" onClick={() => navigate(`/deals/${d.id}`, { state: { voltar: pathname + search } })}>
                      <TableCell className="max-w-0">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Iniciais nome={d.company?.name || d.title} forma={d.company ? "empresa" : "pessoa"} className="max-sm:hidden" />
                          <div className="min-w-0">
                            <Link to={`/deals/${d.id}`} state={{ voltar: pathname + search }} onClick={(e) => e.stopPropagation()}
                              className="block truncate rounded font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                              {d.title}
                            </Link>
                            {d.company && d.company.name !== d.title && <p className="truncate text-xs text-muted-foreground">{d.company.name}</p>}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="hidden truncate md:table-cell">{etapa?.name ?? <span className="text-muted-foreground">Sem etapa</span>}</TableCell>
                      <TableCell className={cn("hidden whitespace-nowrap sm:table-cell", vencida ? "font-semibold text-destructive" : "text-muted-foreground")}
                        title={vencida ? "A data prevista já passou" : undefined}>
                        {d.close_date ? formatarData(d.close_date) : "Sem data"}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <SeletorDeChance titulo={d.title} propria={Number(d.probability) || 0} daEtapa={Number(etapa?.win_probability) || 0}
                          onTrocar={(v) => trocarChance(d, v)} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right font-semibold">
                        {formatarMoeda(Number(d.value) || 0, d.currency || "BRL")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      ))}
    </div>
  );
}

/* ── Os meses lado a lado ──────────────────────────────────────────────────── */

/**
 * As faixas de `lib/previsao` são cumulativas (90% conta nas três). Na barra cada pedaço
 * é só o que a faixa acrescenta, senão o mesmo negócio apareceria três vezes.
 */
const PEDACOS: { rotulo: string; cor: string; valor: (m: MesDePrevisao<unknown>) => number }[] = [
  { rotulo: "80% ou mais", cor: FAIXAS_PREVISAO[0].corCss, valor: (m) => m.comprometido },
  { rotulo: "50% a 79%", cor: FAIXAS_PREVISAO[1].corCss, valor: (m) => m.provavel - m.comprometido },
  { rotulo: "30% a 49%", cor: FAIXAS_PREVISAO[2].corCss, valor: (m) => m.possivel - m.provavel },
  { rotulo: "Abaixo de 30%", cor: "hsl(var(--border))", valor: (m) => m.pipeline - m.possivel },
];

function PorMes({ meses }: { meses: MesDePrevisao<DealWithRelations>[] }) {
  // Todas contra o MESMO máximo: o comprimento compara os meses.
  const maior = Math.max(1, ...meses.map((m) => m.pipeline));
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-baseline justify-between gap-x-6 gap-y-2 space-y-0">
        <CardTitle>Por mês</CardTitle>
        <ul aria-label="Chance de ganho" className="flex flex-wrap gap-x-4 gap-y-1">
          {PEDACOS.map((p) => (
            <li key={p.rotulo} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: p.cor }} />{p.rotulo}
            </li>
          ))}
        </ul>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3">
          {meses.map((m) => (
            <li key={m.chave} className="contents">
              <span className="text-sm">{maiuscula(m.rotulo)}</span>
              <span className="flex h-3 gap-0.5 overflow-hidden rounded-sm" style={{ width: `${Math.max(1, (m.pipeline / maior) * 100)}%` }}>
                {PEDACOS.map((p) => {
                  const valor = p.valor(m);
                  return valor > 0 && (
                    <span key={p.rotulo} title={`Chance de ${p.rotulo.toLowerCase()}: ${formatarMoedaInteira(valor)}`}
                      style={{ flexGrow: valor, flexBasis: 0, background: p.cor }} />
                  );
                })}
              </span>
              <span className="text-right text-sm font-semibold tabular-nums">{formatarMoedaInteira(m.pipeline)}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ── Chance ────────────────────────────────────────────────────────────────── */

const CHANCES = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

/** A chance do negócio, ou a da etapa enquanto ninguém definir outra (em cinza). */
function SeletorDeChance({ titulo, propria, daEtapa, onTrocar }: {
  titulo: string; propria: number; daEtapa: number; onTrocar: (v: number) => Promise<boolean>;
}) {
  // Mostra a escolha na hora; a consulta refeita confirma, e a falha devolve o valor antigo.
  const [escolhida, setEscolhida] = useState<number | null>(null);
  useEffect(() => { setEscolhida(null); }, [propria]);
  const valor = escolhida ?? propria;
  return (
    <Select value={String(valor)} onValueChange={async (v) => { setEscolhida(Number(v)); if (!(await onTrocar(Number(v)))) setEscolhida(null); }}>
      <SelectTrigger aria-label={`Chance de ganho de ${titulo}`} title={valor === 0 && daEtapa > 0 ? "Chance da etapa" : undefined}
        className={cn("w-[5.5rem]", valor === 0 && "text-muted-foreground")}>
        <SelectValue>{valor > 0 ? `${valor}%` : daEtapa > 0 ? `${daEtapa}%` : "Definir"}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="0">{daEtapa > 0 ? `${daEtapa}%, da etapa` : "Não definida"}</SelectItem>
        {/* Um valor antigo, como 45%, entra na lista: sem ele o campo abriria sem nada marcado. */}
        {[...new Set([...CHANCES, valor])].filter((c) => c > 0).sort((a, b) => a - b).map((c) => (
          <SelectItem key={c} value={String(c)}>{c}%</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
