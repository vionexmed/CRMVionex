import { useMemo } from "react";
import { AreaSeries } from "@/components/dashboard/svg/AreaSeries";
import { RankingEmBarras } from "@/components/dashboard/svg/RankingEmBarras";
import { Download } from "@/components/icones";
import { CartaoDeIndicador, GradeDeIndicadores } from "@/components/padrao";
import { CartaoDeRelatorio, GradeDeRelatorio, VazioDoBloco } from "@/components/reports/CartaoDeRelatorio";
import {
  CHART_COLORS, downloadCSV, eixoDosDados, inPeriod, taxa, type Contact, type PeriodRange, type Profile,
} from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { LIFECYCLE_LABELS, type LifecycleStage } from "@/lib/contact-options";
import { chaveDoDia, formatarNumero, lerData } from "@/lib/formato";

const estagioDe = (c: Contact) => (c.lifecycle_stage || "lead") as LifecycleStage;

/**
 * Duas perguntas: quantos CHEGARAM no período, e como a base está HOJE. Os títulos dizem
 * qual é qual, para "contatos" não ser lido como "criados neste mês".
 */
export function ContactsReport({ contacts, periodo, members }: {
  /** A base inteira, já filtrada por responsável. */
  contacts: Contact[]; periodo: PeriodRange; members: Profile[];
}) {
  const novos = useMemo(() => contacts.filter((c) => c.created_at && inPeriod(c.created_at, periodo)), [contacts, periodo]);

  const chegadas = useMemo(() => {
    const datas = novos.map((c) => lerData(c.created_at!));
    const eixo = eixoDosDados(periodo, datas);
    const pontos = eixo.rotulos.map(() => 0);
    for (const d of datas) { const i = eixo.chave(d); if (i >= 0) pontos[i]++; }
    return { ...eixo, pontos };
  }, [novos, periodo]);

  /** O tamanho da base no fim de cada um dos últimos doze meses. */
  const base = useMemo(() => {
    const hoje = new Date();
    const inicio = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1);
    const eixo = eixoDosDados({ start: inicio, end: null }, []);
    const pontos = eixo.rotulos.map(() => 0);
    // Parte de quem já estava na base: a linha termina no total, e não na soma dos doze meses.
    let acumulado = 0;
    for (const c of contacts) {
      const d = c.created_at ? lerData(c.created_at) : null;
      const i = d && d >= inicio ? eixo.chave(d) : -1;
      if (i >= 0) pontos[i]++; else acumulado++;
    }
    return { rotulos: eixo.rotulos, pontos: pontos.map((p) => (acumulado += p)) };
  }, [contacts]);

  /**
   * Por estágio do CICLO DE VIDA, não pela coluna legada `status`, que tem quatro valores
   * onde existem seis. Na ordem do avanço, e não na de tamanho: é um caminho.
   */
  const porEstagio = useMemo(() => {
    const conta = new Map<LifecycleStage, number>();
    for (const c of contacts) conta.set(estagioDe(c), (conta.get(estagioDe(c)) ?? 0) + 1);
    return (Object.keys(LIFECYCLE_LABELS) as LifecycleStage[]).map((e) => ({ nome: LIFECYCLE_LABELS[e], valor: conta.get(e) ?? 0 }));
  }, [contacts]);

  const nomes = useMemo(() => new Map(members.map((m) => [m.id, m.name || m.email || "Sem nome"])), [members]);
  const porPessoa = useMemo(() => {
    const conta = new Map<string, number>();
    for (const c of contacts) {
      const id = c.owner_id && nomes.has(c.owner_id) ? c.owner_id : "";
      conta.set(id, (conta.get(id) ?? 0) + 1);
    }
    return [...conta].map(([id, valor]) => ({ nome: nomes.get(id) ?? "Sem responsável", valor })).sort((a, b) => b.valor - a.valor);
  }, [contacts, nomes]);

  const clientes = contacts.filter((c) => c.lifecycle_stage === "customer").length;

  const exportar = () => downloadCSV(novos.map((c) => ({
    Nome: `${c.first_name} ${c.last_name || ""}`.trim(), "Ciclo de vida": LIFECYCLE_LABELS[estagioDe(c)], Pontuação: c.lead_score,
    Responsável: (c.owner_id && nomes.get(c.owner_id)) || "", "Criado em": c.created_at ? chaveDoDia(c.created_at) : "",
  })), "relatorio-contatos");

  return (
    <div className="min-w-0 space-y-4">
      <GradeDeIndicadores>
        <CartaoDeIndicador rotulo="Novos contatos" valor={formatarNumero(novos.length)} subtexto="No período" />
        <CartaoDeIndicador rotulo="Contatos na base" valor={formatarNumero(contacts.length)} subtexto="Hoje" />
        <CartaoDeIndicador rotulo="Clientes" valor={formatarNumero(clientes)} subtexto="Hoje, pelo ciclo de vida" />
        {/* Sobre TODOS, descartados inclusive: tirá-los da conta inflava a taxa, e é justamente
            quem entrou e não converteu. */}
        <CartaoDeIndicador rotulo="Conversão em cliente" valor={taxa(clientes, contacts.length)} subtexto="Clientes sobre a base" />
      </GradeDeIndicadores>

      <GradeDeRelatorio>
        <CartaoDeRelatorio
          titulo={chegadas.porMes ? "Novos contatos por mês" : "Novos contatos por dia"}
          acoes={<Button variant="outline" size="sm" className="vx-nao-imprime" onClick={exportar} disabled={novos.length === 0}><Download aria-hidden="true" />Exportar CSV</Button>}
        >
          {novos.length > 0 ? (
            <AreaSeries titulo="Novos contatos no período" formatar={formatarNumero} rotulos={chegadas.rotulos}
              series={[{ nome: "Novos contatos", cor: CHART_COLORS[0], pontos: chegadas.pontos, preencher: true }]} />
          ) : <VazioDoBloco>Nenhum contato novo no período.</VazioDoBloco>}
        </CartaoDeRelatorio>
        <CartaoDeRelatorio titulo="Ciclo de vida" descricao="A base hoje">
          {contacts.length > 0 ? <RankingEmBarras itens={porEstagio} parte /> : <VazioDoBloco>Nenhum contato cadastrado.</VazioDoBloco>}
        </CartaoDeRelatorio>

        <CartaoDeRelatorio titulo="Tamanho da base" descricao="Últimos 12 meses">
          <AreaSeries titulo="Contatos na base nos últimos 12 meses" formatar={formatarNumero} rotulos={base.rotulos}
            series={[{ nome: "Contatos na base", cor: CHART_COLORS[0], pontos: base.pontos, preencher: true }]} />
        </CartaoDeRelatorio>
        <CartaoDeRelatorio titulo="Por responsável" descricao="A base hoje">
          {porPessoa.length > 0 ? <RankingEmBarras itens={porPessoa} parte /> : <VazioDoBloco>Nenhum contato cadastrado.</VazioDoBloco>}
        </CartaoDeRelatorio>
      </GradeDeRelatorio>
    </div>
  );
}
