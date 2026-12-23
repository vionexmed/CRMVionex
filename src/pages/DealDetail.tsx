import { useTituloDaAba } from "@/lib/titulo-da-aba";
import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";
import { useCriar } from "@/components/criar/criar";
import { Calendar, Handshake, MoreHorizontal, Pencil, RotateCcw, Trash2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { CompanyDrawer } from "@/components/crm/CompanyDrawer";
import { ContactDrawer } from "@/components/crm/ContactDrawer";
import { DealQualification } from "@/components/crm/DealQualification";
import { EmailComposeModal } from "@/components/crm/EmailComposeModal";
import { SeloDeNegocio } from "@/components/crm/SeloDeNegocio";
import { EmptyState, ErrorState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { getActiveNavItem } from "@/components/layout/navegacao";
import { LinkVoltar } from "@/components/layout/PageHeader";
import { useLigar } from "@/components/ligacao/telefone";
import { montarAcoesRapidas } from "@/components/negocios/acoes-rapidas";
import { ClienteDoNegocio } from "@/components/negocios/ClienteDoNegocio";
import { FormularioDeNegocio } from "@/components/negocios/FormularioDeNegocio";
import { HistoricoDoNegocio } from "@/components/negocios/HistoricoDoNegocio";
import { PerderNegocio } from "@/components/negocios/PerderNegocio";
import { ReagendarAtividade } from "@/components/negocios/ReagendarAtividade";
import { AlertaDeAtraso, FatosDoNegocio, TempoNaEtapa, TrilhaDeEtapas } from "@/components/negocios/ResumoDoNegocio";
import {
  diasNaEtapa, diasParado, etapasEmOrdem, identidadeDoNegocio, proximaAtividade,
  ROTULO_DA_TEMPERATURA, temColunaTemperatura, temperaturaDe,
} from "@/components/negocios/sinais";
import { OrcamentosDoNegocio } from "@/components/orcamentos/OrcamentosDoNegocio";
import { BarraDeMensagem } from "@/components/padrao/BarraDeMensagem";
import { ConfirmarExclusao } from "@/components/padrao/ConfirmarExclusao";
import { BotaoDeIcone } from "@/components/padrao/Controles";
import { activitiesKeys, useDealActivities } from "@/hooks/queries/useActivities";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { dealsKeys, useDeal, useDeleteDeal, useUpdateDealStage, useUpdateDealStatus, useVoltarNegocios } from "@/hooks/queries/useDeals";
import { useLossReasons } from "@/hooks/queries/useLossReasons";
import { useMembers } from "@/hooks/queries/useMembers";
import { usePipelines, usePipelineStages } from "@/hooks/queries/usePipelines";
import { useAcao } from "@/hooks/useAcao";
import { useAuth } from "@/contexts/AuthContext";
import { comLicenca } from "@/lib/ficha-aberta";
import { dealsApi, type AtividadeDoNegocio } from "@/lib/api/deals";
import { formatarData, formatarMoeda, pluralizar } from "@/lib/formato";

type ContactRow = Database["public"]["Tables"]["contacts"]["Row"];
type CompanyRow = Database["public"]["Tables"]["companies"]["Row"];

/**
 * A página de um negócio: onde ele está, o que falta fazer e tudo o que já aconteceu.
 *
 * As peças do resumo são as MESMAS do painel ao lado do quadro (components/negocios), e o
 * formulário de edição é o mesmo do Pipeline: escritos duas vezes, os dois divergiam.
 */
export default function DealDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const ligar = useLigar();
  const { state } = useLocation();
  const qc = useQueryClient();
  const agir = useAcao();
  const { isAdmin } = useAuth();
  // Volta para o quadro COMO ESTAVA: funil, visão, busca e filtros. Aberta por link, vai à raiz.
  const voltarPara = (state as { voltar?: string } | null)?.voltar ?? "/deals";
  const rotuloDeVoltar = getActiveNavItem(voltarPara)?.label ?? "Pipeline";

  const { data: deal, isLoading, isError, refetch } = useDeal(id);
  useTituloDaAba(deal?.title);
  const { data: atividades = [], isLoading: carregandoAtividades } = useDealActivities(id);
  const { data: todasAsEtapas = [] } = usePipelineStages();
  const { data: funis = [] } = usePipelines();
  // Por aqui, e não por embed: não existe FK deals -> profiles (ver lib/api/deals.ts).
  const { data: membros = [] } = useMembers();
  const { data: empresas = [] } = useCompanies();
  // A lista completa: o motivo de uma perda antiga pode ter sido desativado depois.
  const { data: motivos = [] } = useLossReasons(false);

  const { mutateAsync: mudarSituacao, isPending: mudandoSituacao } = useUpdateDealStatus();
  const { mutateAsync: mudarEtapa } = useUpdateDealStage();
  const { mutateAsync: voltarNegocios } = useVoltarNegocios();
  const criar = useCriar();
  const { mutateAsync: excluirNegocio } = useDeleteDeal();

  const [editando, setEditando] = useState(false);
  const [perdendo, setPerdendo] = useState(false);
  const [escrevendoEmail, setEscrevendoEmail] = useState(false);
  const [paraReagendar, setParaReagendar] = useState<AtividadeDoNegocio | null>(null);
  const [contatoNoPainel, setContatoNoPainel] = useState<ContactRow | null>(null);
  const [empresaNoPainel, setEmpresaNoPainel] = useState<CompanyRow | null>(null);
  /** Quantas atividades vão embora junto. null: diálogo fechado. */
  const [exclusao, setExclusao] = useState<{ atividades: number } | null>(null);

  if (isLoading) return <Carregando voltarPara={voltarPara} rotulo={rotuloDeVoltar} />;

  // Falha e "não existe" são telas diferentes: `maybeSingle()` devolve null para o que não
  // existe e lança para a falha. Juntas, um erro de consulta devolvia a pessoa para a lista
  // como se o clique não tivesse acontecido.
  if (isError) {
    return (
      <div className="space-y-4">
        <LinkVoltar para={voltarPara} rotulo={rotuloDeVoltar} />
        <ErrorState titulo="Não deu para carregar o negócio" descricao="Seus dados estão salvos. Tente de novo em instantes." onTentarNovamente={() => refetch()} />
      </div>
    );
  }
  if (!deal) {
    return (
      <div className="space-y-4">
        <LinkVoltar para={voltarPara} rotulo={rotuloDeVoltar} />
        <EmptyState icone={Handshake} titulo="Negócio não encontrado" descricao="Ele pode ter sido excluído, ou o link está incompleto." />
      </div>
    );
  }

  // Só as etapas DO FUNIL DESTE NEGÓCIO: a consulta traz as de todos, e `deals` não guarda o
  // funil (ele se descobre pela etapa). Com a lista inteira, mover o negócio podia trocá-lo de
  // funil em silêncio. Sem etapa, vale o funil padrão, para dar como escolher uma.
  const etapaAtual = todasAsEtapas.find((e) => e.id === deal.stage_id);
  const funil = funis.find((f) => f.id === etapaAtual?.pipeline_id) ?? funis.find((f) => f.is_default) ?? funis[0];
  const etapas = etapasEmOrdem(todasAsEtapas.filter((e) => e.pipeline_id === (etapaAtual?.pipeline_id ?? funil?.id)));

  const situacao = deal.status ?? "open";
  const aberto = situacao === "open";
  const identidade = identidadeDoNegocio(deal);
  const comAtividades = { ...deal, atividades };
  const proxima = proximaAtividade(atividades);
  const temperatura = temperaturaDe(deal);
  const chance = Number(deal.probability) || 0;
  const chanceDaEtapa = Number(etapaAtual?.win_probability) || 0;
  const responsavel = membros.find((m) => m.id === deal.owner_id)?.name;
  const cliente = [deal.company?.name !== deal.title ? deal.company?.name : null, identidade.nomeContato].filter(Boolean).join(", ");
  const recarregarNegocio = () => qc.invalidateQueries({ queryKey: dealsKeys.detail(deal.id) });

  /** O negócio como está agora: é para ele que "Desfazer" volta. */
  const desfazer = () => voltarNegocios([deal]);
  const marcarGanho = () => {
    void agir(() => mudarSituacao({ id: deal.id, status: "won" }), { ok: "Negócio marcado como ganho", erro: "Não deu para atualizar o negócio", desfazer });
  };
  const reabrir = () => {
    void agir(() => mudarSituacao({ id: deal.id, status: "open" }), { ok: "Negócio reaberto", erro: "Não deu para reabrir o negócio", desfazer });
  };
  const moverPara = (stageId: string) => {
    void agir(() => mudarEtapa({ id: deal.id, stageId }), {
      ok: `Movido para ${etapas.find((e) => e.id === stageId)?.name ?? "outra etapa"}`, erro: "Não deu para mudar a etapa", desfazer,
    });
  };
  const confirmLoss = async (lossReasonId: string | null, lossReasonNote: string | null) => {
    // `loss_reason_id` leva a categoria, `loss_reason` só a observação (ver dealsApi.updateStatus).
    const ok = await agir(() => mudarSituacao({ id: deal.id, status: "lost", lossReasonId, lossReasonNote }), {
      ok: "Negócio marcado como perdido", erro: "Não deu para marcar como perdido", desfazer,
    });
    if (ok) setPerdendo(false);
  };
  const pedirExclusao = () => {
    void agir(async () => setExclusao(await dealsApi.contarVinculos(deal.id)), { erro: "Não deu para verificar o histórico do negócio" });
  };
  const confirmarExclusao = async () => {
    const ok = await agir(() => excluirNegocio({ id: deal.id, comVinculos: exclusao!.atividades > 0 }), {
      ok: "Negócio excluído", erro: "Não deu para excluir o negócio",
    });
    if (ok) navigate(voltarPara, { replace: true });
  };

  return (
    <div className="space-y-4">
      <div>
        <LinkVoltar para={voltarPara} rotulo={rotuloDeVoltar} className="-mt-2 mb-1" />
        <header className="mb-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 max-w-full items-center gap-3">
            <Iniciais nome={identidade.nomeIniciais} forma={identidade.forma} tamanho="lg" className="h-12 w-12 text-sm max-sm:hidden" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 data-traco className="vx-titulo-tela break-words">{deal.title}</h1>
                {!aberto && <SeloDeNegocio status={situacao} />}
              </div>
              <p className="truncate text-sm text-muted-foreground">{cliente || "Sem empresa ou contato"}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {aberto && (
              <>
                <Button onClick={marcarGanho} disabled={mudandoSituacao}>Marcar como ganho</Button>
                <Button variant="outline" onClick={() => setPerdendo(true)} disabled={mudandoSituacao}>Perdido</Button>
              </>
            )}
            <Button variant="outline" onClick={() => setEditando(true)}><Pencil /><span className="max-sm:sr-only">Editar</span></Button>
            {/* Só para admin: o banco recusa a exclusão dos outros, mas as atividades já teriam ido. */}
            {isAdmin && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <BotaoDeIcone icone={<MoreHorizontal />} aria-label="Mais ações do negócio" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={pedirExclusao} className="text-destructive"><Trash2 />Excluir negócio</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </header>
      </div>

      {!aberto && (
        <BarraDeMensagem
          tom={situacao === "won" ? "sucesso" : "info"}
          acao={<Button variant="outline" size="sm" onClick={reabrir} disabled={mudandoSituacao} className="shrink-0"><RotateCcw />Reabrir</Button>}
        >
          <span className="font-semibold">
            {situacao === "won" ? "Ganho" : "Perdido"}{deal.close_date ? ` em ${formatarData(deal.close_date)}` : ""}.
          </span>{" "}
          {situacao === "lost" && <span className="text-muted-foreground">{motivoDaPerda(deal, motivos)}</span>}
        </BarraDeMensagem>
      )}

      {aberto && proxima?.atrasada && (
        <AlertaDeAtraso proxima={proxima} onReagendar={() => setParaReagendar(proxima.atividade)} />
      )}

      {/* Negócio aberto sem nada marcado é o que esfria sem ninguém perceber. */}
      {aberto && !proxima && !carregandoAtividades && (
        <BarraDeMensagem tom="info" acao={(
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => criar({ tipo: "atividade", atividade: "task", negocio: deal.id, contato: deal.contact_id })}>
            <Calendar />Agendar
          </Button>
        )}>
          Nenhum próximo passo agendado.
        </BarraDeMensagem>
      )}

      <Card>
        <section aria-label="Resumo do negócio" className="vx-respiro space-y-4">
          <FatosDoNegocio
            className="vx-fatos sm:grid-cols-3 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]"
            fatos={[
              { rotulo: "Valor", valor: <span className="tabular-nums">{formatarMoeda(Number(deal.value) || 0, deal.currency || "BRL")}</span> },
              { rotulo: aberto ? "Previsão de fechamento" : "Fechado em", valor: deal.close_date ? formatarData(deal.close_date) : "Sem data" },
              // A do negócio quando alguém a definiu; senão a da etapa, dita como tal.
              { rotulo: "Chance de ganho", valor: chance > 0 ? `${chance}%` : chanceDaEtapa > 0 ? `${chanceDaEtapa}% (da etapa)` : "Não definida" },
              { rotulo: "Responsável", valor: responsavel || "Ninguém" },
              ...(temColunaTemperatura(deal)
                ? [{ rotulo: "Temperatura", valor: temperatura ? ROTULO_DA_TEMPERATURA[temperatura] : "Não definida" }]
                : []),
            ]}
          />
          {etapas.length > 0 && (
            <div className="space-y-2">
              <TrilhaDeEtapas ampla etapas={etapas} atualId={deal.stage_id} status={situacao}
                onEscolher={moverPara} />
              {aberto && <TempoNaEtapa naEtapa={diasNaEtapa(deal)} parado={diasParado(comAtividades)} />}
            </div>
          )}
        </section>
      </Card>

      <div className="vx-duas-colunas grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <HistoricoDoNegocio deal={deal} atividades={atividades} carregando={carregandoAtividades} onReagendar={setParaReagendar} />

        <div className="space-y-4">
          <ClienteDoNegocio
            deal={deal}
            acoes={montarAcoesRapidas({ deal, registrar: () => {}, escreverEmail: () => setEscrevendoEmail(true), ligar })
              .filter((a) => a.chave === "email" || a.chave === "whatsapp" || (a.chave === "ligar" && ligar && deal.contact?.phone))}
            onAbrirContato={() => comLicenca(() => setContatoNoPainel(deal.contact ?? null))}
            onAbrirEmpresa={() => comLicenca(() => setEmpresaNoPainel(deal.company ?? null))}
            onVincular={() => setEditando(true)}
          />
          <OrcamentosDoNegocio dealId={deal.id} contactId={deal.contact_id} />
          <DealQualification dealId={deal.id} qualification={deal.qualification} onUpdate={recarregarNegocio} />
          <Card>
            <CardHeader><CardTitle>Detalhes</CardTitle></CardHeader>
            <CardContent>
              <FatosDoNegocio fatos={[
                { rotulo: "Criado em", valor: deal.created_at ? formatarData(deal.created_at) : "" },
                { rotulo: "Origem", valor: identidade.origem ?? "Não informada" },
                { rotulo: "Funil", valor: funil?.name ?? "Sem funil" },
              ]} />
            </CardContent>
          </Card>
        </div>
      </div>

      <FormularioDeNegocio aberto={editando} onFechar={() => setEditando(false)} negocio={deal} etapas={etapas} comTemperatura={temColunaTemperatura(deal)} />
      <PerderNegocio quantos={perdendo ? 1 : 0} onFechar={() => setPerdendo(false)} onConfirmar={confirmLoss} />
      <ReagendarAtividade atividade={paraReagendar} onFechar={() => setParaReagendar(null)} />

      {/* As fichas gravam direto no supabase, fora do react-query: sem invalidar o negócio
          também, o nome antigo continuaria aqui depois de editado. */}
      <ContactDrawer
        contact={contatoNoPainel}
        onClose={() => setContatoNoPainel(null)}
        onUpdate={() => { qc.invalidateQueries({ queryKey: ["contacts"] }); void recarregarNegocio(); }}
        companies={empresas}
      />
      <CompanyDrawer
        company={empresaNoPainel}
        onClose={() => setEmpresaNoPainel(null)}
        onUpdate={() => { qc.invalidateQueries({ queryKey: ["companies"] }); void recarregarNegocio(); }}
      />
      <EmailComposeModal
        open={escrevendoEmail}
        onOpenChange={setEscrevendoEmail}
        defaultTo={deal.contact?.email || ""}
        defaultContactId={deal.contact_id || undefined}
        defaultDealId={deal.id}
        onSent={() => {
          setEscrevendoEmail(false);
          qc.invalidateQueries({ queryKey: activitiesKeys.byDeal(deal.id) });
          qc.invalidateQueries({ queryKey: ["deals"] });
        }}
      />

      {/* `activities.deal_id` não tem ON DELETE: o histórico vai antes do negócio, e o
          PostgREST não dá transação. Por isso a contagem, e não um "tem certeza?". */}
      <ConfirmarExclusao aberto={!!exclusao} titulo={`Excluir “${deal.title}”?`} onConfirmar={confirmarExclusao} onFechar={() => setExclusao(null)}>
        {exclusao && exclusao.atividades > 0
          ? `O negócio e ${exclusao.atividades === 1 ? "a atividade" : `as ${exclusao.atividades} atividades`} do histórico ${pluralizar(2, "deixa", "deixam")} de existir. E-mails e mensagens continuam na ficha do contato.`
          : "O negócio deixa de existir. O contato e a empresa continuam cadastrados."}
      </ConfirmarExclusao>
    </div>
  );
}

/** O rótulo do catálogo e a observação. Linhas antigas só têm o texto, às vezes já concatenado. */
function motivoDaPerda(
  deal: { loss_reason_id: string | null; loss_reason: string | null },
  motivos: { id: string; label: string }[],
): string {
  const categoria = deal.loss_reason_id ? motivos.find((m) => m.id === deal.loss_reason_id)?.label : null;
  return [categoria, deal.loss_reason].filter(Boolean).join(": ") || "Sem motivo registrado.";
}

function Carregando({ voltarPara, rotulo }: { voltarPara: string; rotulo: string }) {
  return (
    <div className="space-y-4" aria-busy="true">
      <LinkVoltar para={voltarPara} rotulo={rotulo} className="-mt-2" />
      <Skeleton className="h-12 w-72 max-w-full" />
      <Skeleton className="h-36 rounded-lg" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Skeleton className="h-80 rounded-lg" />
        <Skeleton className="h-80 rounded-lg" />
      </div>
    </div>
  );
}
