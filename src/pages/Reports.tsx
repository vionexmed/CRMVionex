/**
 * Relatórios: visão geral, vendas, atendimento, atividades, contatos, marketing e o montador.
 *
 * Um período só para as abas de lista, no cabeçalho, com responsável e funil ao lado. Aba e
 * período moram na URL: o link mandado a um colega abre o mesmo relatório. A previsão vive no
 * Pipeline, onde estão os negócios que ela soma.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate, useSearchParams } from "react-router-dom";
import { BotaoDoAgente } from "@/components/agente/BotaoDoAgente";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { PageShell } from "@/components/layout/PageShell";
import { PageTabs } from "@/components/layout/PageTabs";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { Activity, BarChart3, FileText, Megaphone, MessageSquare, Printer, TrendingUp, Users } from "@/components/icones";
import { PainelDoPeriodo } from "@/components/dashboard/PainelDoPeriodo";
import { SeletorDePeriodo } from "@/components/padrao";
import { ActivitiesReport } from "@/components/reports/ActivitiesReport";
import { ContactsReport } from "@/components/reports/ContactsReport";
import { CustomReportBuilder } from "@/components/reports/CustomReportBuilder";
import { MarketingReport } from "@/components/reports/MarketingReport";
import { SalesReport } from "@/components/reports/SalesReport";
import {
  PERIODOS, dataDoNegocio, getPeriodRange, inPeriod, rotuloDoIntervalo,
  type ActivityRow, type Company, type Contact, type Deal, type PeriodFilter, type Pipeline, type Profile, type Stage,
} from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { resolverAba, useAbaNaUrl } from "@/hooks/useAbaNaUrl";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { chaveDoDia, lerData } from "@/lib/formato";
import { buscarEmBlocos } from "@/lib/paginar";

const ABAS = [
  { valor: "geral", rotulo: "Visão geral", icone: TrendingUp },
  { valor: "sales", rotulo: "Vendas", icone: BarChart3 },
  { valor: "atendimento", rotulo: "Atendimento", icone: MessageSquare },
  { valor: "activities", rotulo: "Atividades", icone: Activity },
  { valor: "contacts", rotulo: "Contatos", icone: Users },
  { valor: "marketing", rotulo: "Marketing", icone: Megaphone },
  { valor: "custom", rotulo: "Personalizado", icone: FileText },
] as const;

/**
 * As sete consultas dos relatórios de venda, atividade e contato. Qualquer falha derruba o
 * conjunto: zero é uma AFIRMAÇÃO, e alguém decide com base em "nenhuma venda no período".
 *
 * As quatro listas que crescem vêm em blocos: o PostgREST corta em 1000 linhas sem avisar, e o
 * relatório somaria só uma parte.
 */
async function buscarBase(orgId: string) {
  const [deals, etapas, funis, equipe, activities, contacts, companies] = await Promise.all([
    buscarEmBlocos<Deal>((de, ate) => supabase.from("deals").select("*").eq("org_id", orgId)
      .order("created_at", { ascending: false }).order("id").range(de, ate)),
    supabase.from("pipeline_stages").select("*").eq("org_id", orgId).order("order").throwOnError(),
    supabase.from("pipelines").select("id,name,is_default").eq("org_id", orgId).order("created_at").throwOnError(),
    supabase.from("profiles").select("id,name,email").eq("org_id", orgId).order("name").throwOnError(),
    buscarEmBlocos<ActivityRow>((de, ate) => supabase.from("activities")
      .select("id,type,title,due_date,completed_at,created_at,user_id").eq("org_id", orgId)
      .order("created_at", { ascending: false }).order("id").range(de, ate)),
    buscarEmBlocos<Contact>((de, ate) => supabase.from("contacts")
      .select("id,first_name,last_name,lifecycle_stage,lead_score,created_at,owner_id").eq("org_id", orgId)
      .order("created_at", { ascending: false }).order("id").range(de, ate)),
    buscarEmBlocos<Company>((de, ate) => supabase.from("companies").select("id,name").eq("org_id", orgId)
      .order("id").range(de, ate)),
  ]);
  return {
    deals, activities, contacts, companies,
    stages: (etapas.data ?? []) as Stage[], pipelines: (funis.data ?? []) as Pipeline[], members: (equipe.data ?? []) as Profile[],
  };
}

type Base = Awaited<ReturnType<typeof buscarBase>>;
const VAZIA: Base = { deals: [], activities: [], contacts: [], companies: [], stages: [], pipelines: [], members: [] };

/** O período na URL: `?periodo=30d` ou `?periodo=custom&de=2026-11-03&ate=2026-11-20`. */
function usePeriodoDoRelatorio() {
  const [params, setParams] = useSearchParams();
  const [de, ate] = [params.get("de") ?? "", params.get("ate") ?? ""];
  const datasValidas = [de, ate].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) && de <= ate;
  const pedido = resolverAba<PeriodFilter>(params.get("periodo"), [...PERIODOS.map((p) => p.valor), "custom"], "this_month");
  const periodo = pedido === "custom" && !datasValidas ? "this_month" : pedido;
  // O dia entra na conta: aba aberta de um dia para o outro recalcula no próximo desenho.
  const hoje = chaveDoDia(new Date());
  const intervalo = useMemo(() => getPeriodRange(periodo, lerData(hoje), { de, ate }), [periodo, de, ate, hoje]);

  const trocar = (novo: PeriodFilter, datas?: { de: string; ate: string }) => setParams((atual) => {
    const p = new URLSearchParams(atual);
    p.delete("de"); p.delete("ate");
    if (novo === "this_month") p.delete("periodo"); else p.set("periodo", novo);
    if (novo === "custom" && datas) { p.set("de", datas.de); p.set("ate", datas.ate); }
    return p;
  }, { replace: true });

  return { periodo, intervalo, trocar };
}

export default function Reports() {
  const { orgId } = useOrg();
  const { isAdmin } = useAuth();
  const [params] = useSearchParams();

  const abas = useMemo(() => ABAS.filter((a) => a.valor !== "marketing" || isAdmin), [isAdmin]);
  const [aba, setAba] = useAbaNaUrl("aba", "geral", abas.map((a) => a.valor));
  const { periodo, intervalo, trocar } = usePeriodoDoRelatorio();
  // Fora da URL: a lista válida só existe depois da consulta.
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [pipelineFilter, setPipelineFilter] = useState("all");

  const marketing = aba === "marketing";
  /** As duas abas do painel têm período e exportação próprios, desenhados neste lugar do cabeçalho. */
  const painel = aba === "geral" || aba === "atendimento";
  const [lugarDasAcoes, setLugarDasAcoes] = useState<HTMLElement | null>(null);
  const base = useQuery({
    queryKey: ["relatorios", orgId],
    queryFn: () => buscarBase(orgId!),
    enabled: !!orgId && !marketing && !painel,
    // Negócio ganho agora há pouco tem de aparecer: o que estava em cache aparece já, e atualiza.
    refetchOnMount: "always",
  });
  const { deals, activities, contacts, companies, stages, pipelines, members } = base.data ?? VAZIA;

  /** Responsável e funil, sem recorte de período: é a base da foto de hoje. */
  const negociosDoFiltro = useMemo(() => {
    const doFunil = pipelineFilter === "all" ? null : new Set(stages.filter((s) => s.pipeline_id === pipelineFilter).map((s) => s.id));
    return deals.filter((d) =>
      (ownerFilter === "all" || d.owner_id === ownerFilter) && (!doFunil || (!!d.stage_id && doFunil.has(d.stage_id))));
  }, [deals, ownerFilter, pipelineFilter, stages]);
  const negociosDoPeriodo = useMemo(() => negociosDoFiltro.filter((d) => inPeriod(dataDoNegocio(d), intervalo)), [negociosDoFiltro, intervalo]);
  const atividadesDoFiltro = useMemo(
    () => (ownerFilter === "all" ? activities : activities.filter((a) => a.user_id === ownerFilter)), [activities, ownerFilter]);
  const contatosDoFiltro = useMemo(
    () => (ownerFilter === "all" ? contacts : contacts.filter((c) => c.owner_id === ownerFilter)), [contacts, ownerFilter]);
  const etapasDoFiltro = useMemo(
    () => (pipelineFilter === "all" ? stages : stages.filter((s) => s.pipeline_id === pipelineFilter)), [stages, pipelineFilter]);

  if (!orgId) return <SemOrganizacao />;
  // O endereço antigo da previsão, que era uma aba daqui.
  if (params.get("aba") === "forecast") return <Navigate to="/deals?visao=forecast" replace />;

  const pessoa = members.find((m) => m.id === ownerFilter);
  const funil = pipelines.find((p) => p.id === pipelineFilter);
  const rotuloDoPeriodo = periodo === "custom" ? null : PERIODOS.find((p) => p.valor === periodo)?.rotulo;

  return (
    <PageShell
      title="Relatórios"
      actions={painel ? <div ref={setLugarDasAcoes} className="vx-nao-imprime flex flex-wrap items-center gap-2" /> : (
        <div className="vx-nao-imprime flex flex-wrap items-center gap-2" role="group" aria-label="Filtros dos relatórios">
          {!marketing && (
            <>
              <Select value={ownerFilter} onValueChange={setOwnerFilter}>
                <SelectTrigger aria-label="Responsável" className="w-auto min-w-32 max-w-56 gap-2 sm:min-w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toda a equipe</SelectItem>
                  {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>)}
                </SelectContent>
              </Select>
              {pipelines.length > 1 && (
                <Select value={pipelineFilter} onValueChange={setPipelineFilter}>
                  <SelectTrigger aria-label="Funil" className="w-auto min-w-32 max-w-56 gap-2 sm:min-w-40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os funis</SelectItem>
                    {pipelines.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </>
          )}
          <SeletorDePeriodo
            compactoNoCelular
            rotulo="Período"
            valor={periodo} opcoes={PERIODOS} onChange={(p) => trocar(p)}
            intervalo={rotuloDoIntervalo(intervalo)}
            datas={{
              ativas: periodo === "custom",
              de: intervalo.start ? chaveDoDia(intervalo.start) : "",
              ate: intervalo.end ? chaveDoDia(new Date(Math.min(Date.now(), intervalo.end.getTime() - 1))) : "",
              onAplicar: (de, ate) => trocar("custom", { de, ate }),
            }}
          />
          <BotaoDoAgente recorte={[abas.find((a) => a.valor === aba)?.rotulo, rotuloDoPeriodo, rotuloDoIntervalo(intervalo), !marketing && (pessoa ? pessoa.name || pessoa.email : "toda a equipe"), !marketing && funil?.name].filter(Boolean).join(", ")} />
          <Button variant="outline" className="max-sm:w-11 max-sm:px-0" onClick={() => window.print()}>
            <Printer aria-hidden="true" /><span className="max-sm:sr-only">Exportar PDF</span>
          </Button>
        </div>
      )}
    >
      {/* Só no papel: sem os filtros à vista, a folha precisa dizer o que ela mostra. */}
      <p className="hidden text-sm print:block">
        {!painel && [abas.find((a) => a.valor === aba)?.rotulo, rotuloDoPeriodo, rotuloDoIntervalo(intervalo),
          !marketing && (pessoa ? pessoa.name || pessoa.email : "Toda a equipe"), !marketing && funil?.name].filter(Boolean).join(" · ")}
      </p>
      <Tabs value={aba} onValueChange={setAba} className="w-full min-w-0">
        <PageTabs className="vx-nao-imprime" abas={abas} />

        {painel ? (
          <TabsContent value={aba} className="mt-4 flex flex-col gap-4"><PainelDoPeriodo visao={aba} acoesEm={lugarDasAcoes} /></TabsContent>
        ) : marketing ? (
          <TabsContent value="marketing" className="mt-4"><MarketingReport periodo={intervalo} /></TabsContent>
        ) : base.isPending ? (
          <LoadingState linhas={6} className="mt-4" />
        ) : base.isError && !base.data ? (
          <ErrorState
            className="mt-4"
            titulo="Não foi possível carregar os relatórios"
            descricao="Uma das consultas falhou. Os números estariam incompletos, então não são exibidos."
            onTentarNovamente={() => void base.refetch()}
          />
        ) : (
          <>
            <TabsContent value="sales" className="mt-4">
              <SalesReport deals={negociosDoPeriodo} todos={negociosDoFiltro} stages={etapasDoFiltro} members={members} companies={companies} />
            </TabsContent>
            <TabsContent value="activities" className="mt-4">
              <ActivitiesReport activities={atividadesDoFiltro} periodo={intervalo} members={members} />
            </TabsContent>
            <TabsContent value="contacts" className="mt-4">
              <ContactsReport contacts={contatosDoFiltro} periodo={intervalo} members={members} />
            </TabsContent>
            <TabsContent value="custom" className="mt-4">
              <CustomReportBuilder
                deals={negociosDoPeriodo}
                contacts={contatosDoFiltro.filter((c) => inPeriod(c.created_at, intervalo))}
                activities={atividadesDoFiltro.filter((a) => inPeriod(a.created_at, intervalo))}
                stages={stages} members={members} companies={companies} orgId={orgId}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </PageShell>
  );
}
