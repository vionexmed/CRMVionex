/**
 * Início (rota /dashboard): como vão as vendas e o que fazer hoje.
 *
 * A montagem é a dos painéis de fábrica do mercado (Salesforce, HubSpot, Zoho, Twenty):
 * números no topo, receita contra a meta, funil por etapa, maiores negócios e, embaixo, a
 * agenda e o que pede atenção. Análise de período livre mora em Relatórios.
 */
import { useMemo, useState } from "react";
import { useCriar } from "@/components/criar/criar";
import { Cartao, Carregando, FalhaNoCartao, SilhuetaNoCartao } from "@/components/inicio/Cartao";
import { Agenda, Atencao, Ranking } from "@/components/inicio/DoDia";
import { FunilPorEtapa, NegociosAbertos } from "@/components/inicio/Funil";
import { Numeros } from "@/components/inicio/Numeros";
import { PrimeirosPassos } from "@/components/inicio/PrimeirosPassos";
import { Meta, ReceitaPorMes } from "@/components/inicio/Receita";
import { useVendas } from "@/components/inicio/useVendas";
import { PERIODOS, porEtapa, rankingDeVendas, receitaPorMes, resumirVendas, ROTULO_DO_PERIODO, type Periodo } from "@/components/inicio/vendas";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { EditarMeta } from "@/components/negocios/FaixaDoFunil";
import { useMetaMensal } from "@/components/negocios/meta-mensal";
import { Pagina } from "@/components/padrao";
import { SeletorDePeriodo } from "@/components/padrao/SeletorDePeriodo";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useMembers } from "@/hooks/queries/useMembers";
import { usePipelines, usePipelineStages } from "@/hooks/queries/usePipelines";
import { useAbaNaUrl } from "@/hooks/useAbaNaUrl";
import { useOrg } from "@/hooks/useOrg";
import { chanceDoNegocio } from "@/lib/previsao";
import { cn, indexarPorId } from "@/lib/utils";

const DE_QUEM = ["equipe", "eu"] as const;

function saudacao(hora: number): string {
  if (hora < 5) return "Boa noite";
  if (hora < 12) return "Bom dia";
  return hora < 18 ? "Boa tarde" : "Boa noite";
}

export default function Dashboard() {
  const { orgId } = useOrg();
  const { user, profile, role } = useAuth();
  const criar = useCriar();
  const { data: membros = [] } = useMembers();
  const { data: funis = [] } = usePipelines();
  const { data: etapas = [] } = usePipelineStages();
  const vendas = useVendas();
  const metaMensal = useMetaMensal().data;
  const [deQuem, setDeQuem] = useAbaNaUrl<(typeof DE_QUEM)[number]>("de", "equipe", DE_QUEM);
  const [periodo, setPeriodo] = useAbaNaUrl<Periodo>("periodo", "mes", PERIODOS);
  const [funilEscolhido, setFunilEscolhido] = useState<string | null>(null);
  const [agora] = useState(() => new Date());

  // Sozinho na empresa, "minhas" e "da equipe" são a mesma coisa.
  const emEquipe = membros.length > 1;
  const dono = emEquipe && deQuem === "eu" ? user?.id ?? null : null;
  const funil = funilEscolhido ?? funis[0]?.id ?? null;

  const painel = useMemo(() => {
    if (!vendas.data) return null;
    const { abertos: todosAbertos, fechados: todosFechados } = vendas.data;
    const doDono = <T extends { owner_id: string | null }>(l: T[]) => (dono ? l.filter((d) => d.owner_id === dono) : l);
    const abertos = doDono(todosAbertos);
    const fechados = doDono(todosFechados);
    const porId = indexarPorId(etapas);
    const base = { periodo, agora, chance: (d: (typeof abertos)[number]) => chanceDoNegocio(d, porId) };
    const resumo = resumirVendas({ ...base, abertos, fechados });
    return {
      abertos, resumo,
      // A meta é da empresa: o arco soma a equipe toda, mesmo com a tela em "Minhas vendas".
      daEmpresa: dono ? resumirVendas({ ...base, abertos: todosAbertos, fechados: todosFechados }) : resumo,
      meses: receitaPorMes(fechados, agora),
      ranking: rankingDeVendas(todosFechados, membros.map((m) => ({ id: m.id, nome: m.name || m.email || "Sem nome" })), resumo.limites),
      nomeDaEtapa: (id: string | null) => (id && porId.get(id)?.name) || "Sem etapa",
    };
  }, [vendas.data, dono, etapas, periodo, agora, membros]);
  const doFunil = useMemo(
    () => (painel ? porEtapa(etapas.filter((e) => e.pipeline_id === funil).sort((a, b) => a.order - b.order), painel.abertos) : []),
    [painel, etapas, funil],
  );

  if (!orgId) return <SemOrganizacao />;

  const nome = profile?.name?.trim().split(/\s+/)[0];
  const data = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(agora);
  const meta = metaMensal?.valor ?? null;
  const falha = <FalhaNoCartao tentar={() => void vendas.refetch()} />;
  const novoNegocio = <Button size="sm" onClick={() => criar({ tipo: "negocio" })}>Novo negócio</Button>;
  // Sem negócio nenhum, "maiores" e "quem mais vendeu" seriam caixas vazias: a agenda sobe.
  const contaNova = !!vendas.data && vendas.data.abertos.length === 0 && vendas.data.fechados.length === 0;
  const semVenda = painel?.meses.every((m) => m.total === 0);

  return (
    <Pagina
      titulo={`${saudacao(agora.getHours())}${nome ? `, ${nome}` : ""}`}
      subtitulo={data.charAt(0).toUpperCase() + data.slice(1)}
      acao={
        <div className="flex flex-wrap items-center gap-2">
          {emEquipe && (
            <Select value={deQuem} onValueChange={(v) => setDeQuem(v as (typeof DE_QUEM)[number])}>
              <SelectTrigger aria-label="De quem são os números" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="equipe">Toda a equipe</SelectItem><SelectItem value="eu">Só o meu</SelectItem></SelectContent>
            </Select>
          )}
          <SeletorDePeriodo rotulo="Período das vendas" valor={periodo} onChange={setPeriodo} opcoes={PERIODOS.map((p) => ({ valor: p, rotulo: ROTULO_DO_PERIODO[p] }))} />
        </div>
      }
    >
      <PrimeirosPassos />

      {!vendas.isError && <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><Numeros resumo={painel?.resumo ?? null} periodo={periodo} /></div>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Cartao titulo="Receita por mês" para="/reports?aba=sales" rotuloDoLink="Relatório" className="xl:col-span-8">
          {vendas.isError ? falha : !painel ? <Carregando linhas={5} />
            : semVenda ? <SilhuetaNoCartao forma="colunas" titulo="Sua receita aparece aqui" acao={novoNegocio}>Marque um negócio como ganho e ele entra no mês em que fechou.</SilhuetaNoCartao>
            : <ReceitaPorMes meses={painel.meses} meta={dono ? null : meta} />}
        </Cartao>
        <Cartao titulo={dono ? "Meta da empresa" : `Meta ${{ mes: "do mês", trimestre: "do trimestre", ano: "do ano" }[periodo]}`} className="xl:col-span-4"
          acao={role === "owner" && metaMensal?.coluna ? <span className="text-sm text-primary"><EditarMeta meta={meta} rotulo="Editar" /></span> : undefined}>
          {vendas.isError ? falha : !painel ? <Carregando linhas={5} />
            : <Meta vendido={painel.daEmpresa.atual.total} previsao={painel.daEmpresa.previsao} meta={meta === null ? null : meta * painel.daEmpresa.meses} />}
        </Cartao>

        <Cartao
          titulo="Funil por etapa" para="/deals" rotuloDoLink="Abrir funil" className={contaNova ? "xl:col-span-4" : "xl:col-span-5"}
          acao={funis.length > 1 ? (
            <Select value={funil ?? undefined} onValueChange={setFunilEscolhido}>
              <SelectTrigger aria-label="Qual funil" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>{funis.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
          ) : undefined}
        >
          {vendas.isError ? falha : !painel ? <Carregando linhas={5} />
            : doFunil.every((e) => e.quantidade === 0) ? <SilhuetaNoCartao forma="linhas" titulo="O funil está vazio" acao={novoNegocio}>Crie um negócio e veja em que etapa o dinheiro está.</SilhuetaNoCartao>
            : <FunilPorEtapa etapas={doFunil} />}
        </Cartao>
        {contaNova ? <><Agenda dono={dono} className="xl:col-span-4" /><Atencao dono={dono} className="xl:col-span-4" /></>
          : painel ? <NegociosAbertos abertos={painel.abertos} nomeDaEtapa={painel.nomeDaEtapa} className="xl:col-span-7" />
          : <Cartao titulo="Negócios em aberto" className="xl:col-span-7">{vendas.isError ? falha : <Carregando linhas={5} />}</Cartao>}
      </div>

      {!contaNova && <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-2", emEquipe && "xl:grid-cols-3")}>
        <Agenda dono={dono} />
        <Atencao dono={dono} />
        {emEquipe && painel && <Ranking pessoas={painel.ranking} className="max-xl:lg:col-span-2" />}
      </div>}
    </Pagina>
  );
}
