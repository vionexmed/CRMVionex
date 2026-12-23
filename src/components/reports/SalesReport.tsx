import { useMemo, useState } from "react";
import { BarrasAgrupadas } from "@/components/dashboard/svg/BarrasAgrupadas";
import { RankingEmBarras } from "@/components/dashboard/svg/RankingEmBarras";
import { Download } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio, VazioDoBloco } from "@/components/reports/CartaoDeRelatorio";
import { CelulaDeNumero } from "@/components/reports/CelulaDeNumero";
import {
  MONTHS_PT, dataDoNegocio, downloadCSV, fmt, pct, taxa, type Company, type Deal, type Profile, type Stage,
} from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLossReasons } from "@/hooks/queries/useLossReasons";
import { chaveDoDia, formatarNumero, lerData, pluralizar } from "@/lib/formato";
import { indexarPorId } from "@/lib/utils";

const SITUACAO: Record<string, string> = { open: "Em aberto", won: "Ganho", lost: "Perdido" };
const AGRUPAMENTOS = { stage: "Por etapa", owner: "Por responsável", company: "Por empresa", month: "Por mês" } as const;
type Agrupamento = keyof typeof AGRUPAMENTOS;

const valorDe = (d: Deal) => Number(d.value) || 0;
const soma = (ds: Deal[]) => ds.reduce((s, d) => s + valorDe(d), 0);
const dias = (n: number) => `${formatarNumero(n)} ${pluralizar(n, "dia")}`;

export function SalesReport({ deals, todos, stages, members, companies }: {
  /** Do período: fechados pela data do fechamento, abertos pela criação. */
  deals: Deal[];
  /** Sem recorte de período, para o que é foto de hoje. */
  todos: Deal[]; stages: Stage[]; members: Profile[]; companies: Company[];
}) {
  const [groupBy, setGroupBy] = useState<Agrupamento>("stage");
  // Catálogo INTEIRO (inclui desativados): um negócio perdido pode referenciar
  // um motivo que a organização desativou depois -- desativar não apaga o
  // vínculo do negócio, só tira o motivo da lista oferecida a negócios novos.
  const { data: catalogoMotivos } = useLossReasons(false);

  const porId = useMemo(() => ({
    etapa: indexarPorId(stages), pessoa: indexarPorId(members), empresa: indexarPorId(companies), motivo: indexarPorId(catalogoMotivos),
  }), [stages, members, companies, catalogoMotivos]);
  const nomeDaPessoa = (id: string | null) => { const m = id ? porId.pessoa.get(id) : undefined; return m ? m.name || m.email || "Sem nome" : null; };
  /** O rótulo do catálogo e, nos negócios perdidos antes dele existir, o texto livre de então. */
  const motivoDe = (d: Deal) => (d.loss_reason_id && porId.motivo.get(d.loss_reason_id)?.label) || d.loss_reason?.trim() || "Não informado";

  const ganhos = useMemo(() => deals.filter((d) => d.status === "won"), [deals]);
  const perdidos = useMemo(() => deals.filter((d) => d.status === "lost"), [deals]);
  const abertos = deals.length - ganhos.length - perdidos.length;
  const abertosHoje = useMemo(() => todos.filter((d) => d.status === "open"), [todos]);
  const fechados = ganhos.length + perdidos.length;
  const receita = soma(ganhos);

  /**
   * Da criação ao FECHAMENTO, que é o que o painel usa. `updated_at` anda a cada correção de
   * cadastro e esticava o ciclo; negócio lançado depois de fechado conta zero, e não dias negativos.
   */
  const ciclo = useMemo(() => {
    if (ganhos.length === 0) return null;
    const total = ganhos.reduce((s, d) => {
      const fim = lerData(d.close_date ?? d.updated_at ?? new Date());
      return s + Math.max(0, Math.floor((fim.getTime() - new Date(d.created_at ?? fim).getTime()) / 86_400_000));
    }, 0);
    return Math.round(total / ganhos.length);
  }, [ganhos]);

  const motivos = useMemo(() => {
    const conta = new Map<string, number>();
    for (const d of perdidos) { const m = motivoDe(d); conta.set(m, (conta.get(m) ?? 0) + 1); }
    return [...conta].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor).slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `motivoDe` só depende do catálogo
  }, [perdidos, porId]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, { rotulo: string; total: number; ganhos: number; perdidos: number; valor: number }>();
    for (const d of deals) {
      const mes = lerData(dataDoNegocio(d) ?? new Date());
      const [chave, rotulo] =
        groupBy === "stage" ? [d.stage_id, (d.stage_id && porId.etapa.get(d.stage_id)?.name) || "Sem etapa"]
        : groupBy === "owner" ? [d.owner_id, nomeDaPessoa(d.owner_id) ?? "Sem responsável"]
        : groupBy === "company" ? [d.company_id, (d.company_id && porId.empresa.get(d.company_id)?.name) || "Sem empresa"]
        : [chaveDoDia(mes).slice(0, 7), `${MONTHS_PT[mes.getMonth()]} ${mes.getFullYear()}`];
      const g = mapa.get(chave ?? "") ?? { rotulo, total: 0, ganhos: 0, perdidos: 0, valor: 0 };
      g.total++;
      if (d.status === "won") { g.ganhos++; g.valor += valorDe(d); }
      if (d.status === "lost") g.perdidos++;
      mapa.set(chave ?? "", g);
    }
    const linhas = [...mapa.entries()];
    // Etapa segue o funil e mês segue o calendário; pessoa e empresa, quem vendeu mais.
    if (groupBy === "stage") { const ordem = new Map(stages.map((s, i) => [s.id, i])); linhas.sort((a, b) => (ordem.get(a[0]) ?? 999) - (ordem.get(b[0]) ?? 999)); }
    else if (groupBy === "month") linhas.sort((a, b) => b[0].localeCompare(a[0]));
    else linhas.sort((a, b) => b[1].valor - a[1].valor || b[1].total - a[1].total);
    return linhas.map(([, g]) => g);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `nomeDaPessoa` só depende de `porId`
  }, [deals, groupBy, porId, stages]);

  const porPessoa = useMemo(() => {
    const mapa = new Map<string, { nome: string; total: number; ganhos: number; perdidos: number; valor: number }>();
    for (const d of deals) {
      // O que não tem dono na equipe de hoje entra numa linha própria: sem ela a soma da tabela
      // ficava menor que os números do topo.
      const nome = nomeDaPessoa(d.owner_id);
      const chave = nome ? d.owner_id! : "";
      const p = mapa.get(chave) ?? { nome: nome ?? "Sem responsável", total: 0, ganhos: 0, perdidos: 0, valor: 0 };
      p.total++;
      if (d.status === "won") { p.ganhos++; p.valor += valorDe(d); }
      if (d.status === "lost") p.perdidos++;
      mapa.set(chave, p);
    }
    return [...mapa.values()].sort((a, b) => b.valor - a.valor || b.total - a.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `nomeDaPessoa` só depende de `porId`
  }, [deals, porId]);

  /** Foto de hoje, etapa a etapa: quantos, quanto valem e há quantos dias estão nela. */
  const porEtapa = useMemo(() => {
    const mapa = new Map<string, Deal[]>();
    for (const d of abertosHoje) if (d.stage_id) mapa.set(d.stage_id, [...(mapa.get(d.stage_id) ?? []), d]);
    return stages.map((s) => {
      const da = mapa.get(s.id) ?? [];
      // `etapa_desde`: quando o negócio entrou na etapa em que está, e não quando foi criado.
      const espera = da.filter((d) => d.etapa_desde).map((d) => Math.max(0, Math.floor((Date.now() - Date.parse(d.etapa_desde!)) / 86_400_000)));
      return {
        nome: s.name, quantos: da.length, valor: soma(da),
        dias: espera.length ? Math.round(espera.reduce((a, b) => a + b, 0) / espera.length) : null,
      };
    });
  }, [stages, abertosHoje]);

  /**
   * Quantos CHEGARAM a cada etapa sobre quantos chegaram à anterior. Quem está em
   * "Negociação" passou por "Proposta", e ganho passou por todas. Contar só quem
   * está parado em cada etapa dava "conversão" de 300% numa etapa cheia.
   */
  const conversao = useMemo(() => {
    const porFunil = new Map<string, Stage[]>();
    for (const s of stages) porFunil.set(s.pipeline_id, [...(porFunil.get(s.pipeline_id) ?? []), s]);
    return stages.map((s) => {
      const doFunil = porFunil.get(s.pipeline_id)!;
      const posicao = new Map(doFunil.map((e, k) => [e.id, k]));
      const chegaram = (k: number) => deals.filter((d) => {
        const onde = posicao.get(d.stage_id ?? "");
        return onde !== undefined && (d.status === "won" || onde >= k);
      }).length;
      const i = posicao.get(s.id)!;
      return { nome: s.name, valor: i === 0 ? (chegaram(0) > 0 ? 100 : 0) : pct(chegaram(i), chegaram(i - 1)) };
    });
  }, [stages, deals]);

  const exportar = () => downloadCSV(deals.map((d) => ({
    Título: d.title, Valor: d.value, Situação: SITUACAO[d.status ?? "open"] ?? d.status,
    Etapa: (d.stage_id && porId.etapa.get(d.stage_id)?.name) || "", Responsável: nomeDaPessoa(d.owner_id) ?? "",
    Empresa: (d.company_id && porId.empresa.get(d.company_id)?.name) || "",
    "Chance (%)": d.probability, "Data de fechamento": d.close_date,
    "Motivo da perda": d.status === "lost" ? motivoDe(d) : "", "Criado em": d.created_at ? chaveDoDia(d.created_at) : "",
  })), "relatorio-vendas");

  const maiorValor = Math.max(1, ...porEtapa.map((e) => e.valor));

  return (
    <div className="min-w-0 space-y-4">
      <GradeDeIndicadores>
        <CartaoDeIndicador rotulo="Receita ganha" valor={fmt(receita)} subtexto={`${ganhos.length} ${pluralizar(ganhos.length, "negócio ganho", "negócios ganhos")}`} />
        <CartaoDeIndicador rotulo="Taxa de ganho" valor={taxa(ganhos.length, fechados)} subtexto={`${ganhos.length} de ${fechados} ${pluralizar(fechados, "fechado")}`} />
        <CartaoDeIndicador rotulo="Perdidos" valor={formatarNumero(perdidos.length)} subtexto={fmt(soma(perdidos))} />
        <CartaoDeIndicador rotulo="Ticket médio" valor={ganhos.length ? fmt(receita / ganhos.length) : "Sem dados"} subtexto="Por negócio ganho" />
        <CartaoDeIndicador rotulo="Ciclo médio" valor={ciclo === null ? "Sem dados" : dias(ciclo)} subtexto="Da criação ao ganho" />
      </GradeDeIndicadores>

      <GradeDeRelatorio>
        <CartaoDeRelatorio
          titulo="Negócios do período" rente
          acoes={<div className="vx-nao-imprime flex gap-2">
            <Select value={groupBy} onValueChange={(v) => setGroupBy(v as Agrupamento)}>
              <SelectTrigger aria-label="Agrupar por" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(AGRUPAMENTOS).map(([v, rotulo]) => <SelectItem key={v} value={v}>{rotulo}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={exportar} disabled={deals.length === 0}><Download aria-hidden="true" />Exportar CSV</Button>
          </div>}
        >
          <TabelaDeResultados linhas={grupos} rotulo={groupBy === "owner" ? "Responsável" : groupBy === "company" ? "Empresa" : groupBy === "month" ? "Mês" : "Etapa"}
            vazio="Nenhum negócio no período." />
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Situação" descricao="Fechados pela data de fechamento, abertos pela criação">
          {/* A cor pertence à LINHA: ganho é verde, perdido é vermelho, aberto é a cor de destaque. */}
          <BarrasAgrupadas
            linhas={[
              { nome: "Em aberto", valor: abertos, cor: "hsl(var(--primary))" },
              { nome: "Ganhos", valor: ganhos.length, cor: "hsl(var(--success-fill))" },
              { nome: "Perdidos", valor: perdidos.length, cor: "hsl(var(--destructive-fill))" },
            ]}
            rotulo={(l) => l.nome}
            formatar={formatarNumero}
            vazio="Nenhum negócio no período."
            series={[{ nome: "Negócios", cor: (l) => l.cor, valor: (l) => l.valor }]}
          />
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Em aberto por etapa" descricao="Hoje, sem recorte de período" rente>
          <div className="vx-table rounded-none border-0 shadow-none">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Etapa</TableHead>
                  <TableHead className="w-24 text-right">Negócios</TableHead>
                  <TableHead className="hidden w-[24%] sm:table-cell"><span className="sr-only">Comparação do valor</span></TableHead>
                  <TableHead className="w-32 text-right">Valor</TableHead>
                  <TableHead className="hidden w-32 text-right sm:table-cell">Tempo na etapa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {porEtapa.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">Nenhuma etapa configurada.</TableCell></TableRow>}
                {porEtapa.map((e, n) => (
                  <TableRow key={n}>
                    <TableCell className="max-w-0 truncate" title={e.nome}>{e.nome}</TableCell>
                    <CelulaDeNumero valor={e.quantos} />
                    <TableCell className="hidden sm:table-cell">
                      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(e.valor / maiorValor) * 100}%` }} />
                      </div>
                    </TableCell>
                    <CelulaDeNumero valor={e.valor} formatar={fmt} forte />
                    <TableCell className="hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">{e.dias === null ? "" : e.dias === 0 ? "Hoje" : dias(e.dias)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Avanço entre etapas" descricao="Dos que chegaram à etapa anterior, quantos seguiram">
          {conversao.some((c) => c.valor > 0)
            ? <RankingEmBarras itens={conversao} formatar={(v) => `${v}%`} />
            : <VazioDoBloco>Nenhum negócio no período.</VazioDoBloco>}
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Por responsável" rente>
          <TabelaDeResultados linhas={porPessoa.map((p) => ({ ...p, rotulo: p.nome }))} rotulo="Responsável" pessoas vazio="Nenhum negócio no período." />
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Motivos de perda" descricao="Dos perdidos no período">
          {motivos.length > 0
            ? <RankingEmBarras itens={motivos} parte />
            : <VazioDoBloco>Nenhuma perda no período.</VazioDoBloco>}
        </CartaoDeRelatorio>
      </GradeDeRelatorio>
    </div>
  );
}

/** A mesma tabela para etapa, pessoa, empresa e mês: total, ganhos, perdidos, taxa e receita. */
function TabelaDeResultados({ linhas, rotulo, vazio, pessoas = false }: {
  linhas: { rotulo: string; total: number; ganhos: number; perdidos: number; valor: number }[];
  rotulo: string; vazio: string; pessoas?: boolean;
}) {
  return (
    <div className="vx-table max-h-[460px] overflow-y-auto rounded-none border-0 shadow-none">
      <Table containerClassName="overflow-visible">
        <TableHeader>
          <TableRow>
            <TableHead>{rotulo}</TableHead>
            <TableHead className="w-16 text-right">Total</TableHead>
            <TableHead className="hidden w-20 text-right sm:table-cell">Ganhos</TableHead>
            <TableHead className="hidden w-20 text-right sm:table-cell">Perdidos</TableHead>
            <TableHead className="hidden w-28 text-right md:table-cell">Taxa de ganho</TableHead>
            <TableHead className="w-32 text-right">Receita ganha</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">{vazio}</TableCell></TableRow>}
          {linhas.map((l, n) => (
            <TableRow key={n}>
              <TableCell className="max-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  {pessoas && <Iniciais nome={l.rotulo} tamanho="sm" />}
                  <span className="truncate" title={l.rotulo}>{l.rotulo}</span>
                </span>
              </TableCell>
              <CelulaDeNumero valor={l.total} />
              <CelulaDeNumero valor={l.ganhos} className="hidden sm:table-cell" />
              <CelulaDeNumero valor={l.perdidos} className="hidden sm:table-cell" />
              <TableCell className="hidden text-right md:table-cell">{taxa(l.ganhos, l.ganhos + l.perdidos)}</TableCell>
              <CelulaDeNumero valor={l.valor} formatar={fmt} forte />
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
