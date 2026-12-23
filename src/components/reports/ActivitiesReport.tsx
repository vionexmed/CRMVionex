import { useMemo } from "react";
import { AreaSeries } from "@/components/dashboard/svg/AreaSeries";
import { RoscaComLegenda } from "@/components/dashboard/svg/RoscaComLegenda";
import { Download } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio, VazioDoBloco } from "@/components/reports/CartaoDeRelatorio";
import { CelulaDeNumero } from "@/components/reports/CelulaDeNumero";
import {
  CHART_COLORS, downloadCSV, eixoDosDados, inPeriod, taxa, type ActivityRow, type PeriodRange, type Profile,
} from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ATIVIDADE_ROTULO, type ActivityType } from "@/lib/atividade-tipos";
import { formatarNumero, lerData } from "@/lib/formato";

/** Na ordem das colunas. A cor é do TIPO: a mesma em qualquer período e com qualquer filtro. */
const TIPOS: { tipo: ActivityType; plural: string }[] = [
  { tipo: "call", plural: "Ligações" }, { tipo: "email", plural: "E-mails" }, { tipo: "meeting", plural: "Reuniões" },
  { tipo: "note", plural: "Notas" }, { tipo: "task", plural: "Tarefas" }, { tipo: "orcamento", plural: "Orçamentos" },
];

type Linha = { nome: string; total: number; porTipo: Record<string, number> };

export function ActivitiesReport({ activities, periodo, members }: {
  /** Já filtradas por responsável; o período se aplica aqui, a cada pergunta. */
  activities: ActivityRow[]; periodo: PeriodRange; members: Profile[];
}) {
  // O que ACONTECEU no período é o concluído nele, pela data da conclusão -- a
  // mesma conta do painel. A reunião marcada para a semana que vem é intenção.
  const concluidas = useMemo(
    () => activities.filter((a) => a.completed_at && inPeriod(a.completed_at, periodo)),
    [activities, periodo],
  );
  const registradas = useMemo(() => activities.filter((a) => inPeriod(a.created_at, periodo)), [activities, periodo]);
  const jaFeitas = registradas.filter((a) => a.completed_at).length;

  const evolucao = useMemo(() => {
    const datas = concluidas.map((a) => lerData(a.completed_at!));
    const eixo = eixoDosDados(periodo, datas);
    const pontos = eixo.rotulos.map(() => 0);
    for (const d of datas) { const i = eixo.chave(d); if (i >= 0) pontos[i]++; }
    return { ...eixo, pontos };
  }, [concluidas, periodo]);

  const porPessoa = useMemo<Linha[]>(() => {
    const nomes = new Map(members.map((m) => [m.id, m.name || m.email || "Sem nome"]));
    const mapa = new Map<string, Linha>();
    for (const a of concluidas) {
      // Atividade de quem não está mais na equipe fica numa linha própria, para a
      // soma da tabela fechar com o total.
      const nome = a.user_id ? nomes.get(a.user_id) : undefined;
      const chave = nome ? a.user_id! : "";
      const linha = mapa.get(chave) ?? { nome: nome ?? "Sem responsável", total: 0, porTipo: {} };
      linha.total++;
      linha.porTipo[a.type] = (linha.porTipo[a.type] ?? 0) + 1;
      mapa.set(chave, linha);
    }
    return [...mapa.values()].sort((a, b) => b.total - a.total);
  }, [members, concluidas]);

  const doTipo = (tipo: string) => porPessoa.reduce((s, p) => s + (p.porTipo[tipo] ?? 0), 0);
  const fatias = TIPOS.map((t, i) => ({ nome: ATIVIDADE_ROTULO[t.tipo], valor: doTipo(t.tipo), cor: CHART_COLORS[i] })).filter((f) => f.valor > 0);

  const exportar = () => downloadCSV(porPessoa.map((p) => ({
    Responsável: p.nome, ...Object.fromEntries(TIPOS.map((t) => [t.plural, p.porTipo[t.tipo] ?? 0])), Total: p.total,
  })), "relatorio-atividades");

  return (
    <div className="min-w-0 space-y-4">
      <GradeDeIndicadores>
        <CartaoDeIndicador rotulo="Concluídas" valor={formatarNumero(concluidas.length)} subtexto="Pela data da conclusão" />
        <CartaoDeIndicador rotulo="Registradas" valor={formatarNumero(registradas.length)} subtexto="Pela data de criação" />
        <CartaoDeIndicador rotulo="Taxa de conclusão" valor={taxa(jaFeitas, registradas.length)} subtexto="Das registradas, quantas já foram feitas" />
      </GradeDeIndicadores>

      <GradeDeRelatorio>
        <CartaoDeRelatorio titulo={evolucao.porMes ? "Concluídas por mês" : "Concluídas por dia"}>
          {concluidas.length > 0 ? (
            <AreaSeries titulo="Atividades concluídas no período" formatar={formatarNumero} rotulos={evolucao.rotulos}
              series={[{ nome: "Concluídas", cor: CHART_COLORS[0], pontos: evolucao.pontos, preencher: true }]} />
          ) : <VazioDoBloco>Nenhuma atividade concluída no período.</VazioDoBloco>}
        </CartaoDeRelatorio>
        <CartaoDeRelatorio titulo="Concluídas por tipo">
          {fatias.length > 0
            ? <RoscaComLegenda rotulo="Atividades concluídas por tipo" formatar={formatarNumero} tamanho={140} fatias={fatias} />
            : <VazioDoBloco>Nenhuma atividade concluída no período.</VazioDoBloco>}
        </CartaoDeRelatorio>
      </GradeDeRelatorio>

      <CartaoDeRelatorio
        titulo="Concluídas por responsável" rente
        acoes={<Button variant="outline" size="sm" className="vx-nao-imprime" onClick={exportar} disabled={porPessoa.length === 0}><Download aria-hidden="true" />Exportar CSV</Button>}
      >
        <div className="vx-table rounded-none border-0 shadow-none">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Responsável</TableHead>
                {TIPOS.map((t) => <TableHead key={t.tipo} className="hidden w-24 text-right md:table-cell">{t.plural}</TableHead>)}
                <TableHead className="w-24 text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {porPessoa.length === 0 && (
                <TableRow><TableCell colSpan={TIPOS.length + 2} className="text-muted-foreground">Nenhuma atividade concluída no período.</TableCell></TableRow>
              )}
              {porPessoa.map((p, n) => (
                <TableRow key={n}>
                  <TableCell className="max-w-0">
                    <span className="flex min-w-0 items-center gap-2"><Iniciais nome={p.nome} tamanho="sm" /><span className="truncate">{p.nome}</span></span>
                  </TableCell>
                  {TIPOS.map((t) => <CelulaDeNumero key={t.tipo} valor={p.porTipo[t.tipo] ?? 0} className="hidden md:table-cell" />)}
                  <CelulaDeNumero valor={p.total} forte />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CartaoDeRelatorio>
    </div>
  );
}
