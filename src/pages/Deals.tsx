import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useOrg } from "@/hooks/useOrg";
import { useAuth } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { useDeals, useUpdateDeal, useUpdateDealStage, useUpdateDealStatus, useBatchUpdateDeals, useVoltarNegocios, dealsKeys } from "@/hooks/queries/useDeals";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { useMembers } from "@/hooks/queries/useMembers";
import { usePipelines, usePipelineStages, useCriarEtapa } from "@/hooks/queries/usePipelines";
import { Button } from "@/components/ui/button";
import {
  SquareKanban, List, LineChart, Loader2, Trophy, XCircle, Trash2,
  MoreHorizontal, Filter, BarChart3, Plus, Settings2,
} from "@/components/icones";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { BarraDeFerramentas, BarraDeMensagem, BotaoTracejado, BotaoDeIcone, ConfirmarExclusao, MenuExibir } from "@/components/padrao";
import { ChipDeFiltro } from "@/components/layout/ListaV1";
import { Paginacao } from "@/components/layout/Paginacao";
import { comLicenca } from "@/lib/ficha-aberta";
import { dealsApi } from "@/lib/api/deals";
import { formatarNumero, pluralizar } from "@/lib/formato";
import { BarraDeSelecao } from "@/components/layout/BarraDeAcoes";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { DEFAULT_PAGE_SIZE } from "@/lib/constants";
import { useToast } from "@/hooks/use-toast";
import { useAcao } from "@/hooks/useAcao";
import { useAoVivo } from "@/hooks/useAoVivo";
import { paginaDaUrl, paginaParaUrl, useVoltarAPrimeira } from "@/hooks/useParametrosDaUrl";
import { avisar } from "@/components/padrao/avisar";
import { DealsKanban } from "@/components/crm/DealsKanban";
import { ContactDrawer } from "@/components/crm/ContactDrawer";
import { EmailComposeModal } from "@/components/crm/EmailComposeModal";
import { DealsList } from "@/components/crm/DealsList";
import { DealsForecast } from "@/components/crm/DealsForecast";
import { DealsFilters, type DealFilters } from "@/components/crm/DealsFilters";
import type { Database } from "@/integrations/supabase/types";
import { mensagemErro } from "@/lib/erro-supabase";
import { indexarPorId } from "@/lib/utils";
import { voltarParaCa } from "@/lib/voltar";
import { PageShell } from "@/components/layout/PageShell";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import type { DealWithRelations } from "@/lib/api/deals";
import { AbaDeFunis, TimeDoFunil } from "@/components/negocios/CabecalhoDoFunil";
import { FaixaDoFunil } from "@/components/negocios/FaixaDoFunil";
import { ChipsDoFunil, SinaisDoFunil } from "@/components/negocios/ChipsDoFunil";
import {
  OPCOES_DE_INTERVALO, OPCOES_DE_ORDEM, SENTIDO_PADRAO, casaComBusca, contarFiltrosAtivos, dentroDoIntervalo, inicioDoIntervalo,
  intervaloDaUrl, normalizarBusca, ordemDaUrl, ordenarNegocios, sentidoDaUrl, type OrdemDoFunil, type Sentido,
} from "@/components/negocios/ordem-e-intervalo";
import { COR_PADRAO_DE_ETAPA } from "@/components/crm/LinhaDeEtapa";
import { FormularioDeNegocio } from "@/components/negocios/FormularioDeNegocio";
import { PainelDoNegocio } from "@/components/negocios/PainelDoNegocio";
import { PerderNegocio } from "@/components/negocios/PerderNegocio";
import type { TipoParaRegistrar } from "@/components/negocios/acoes-rapidas";
import {
  etapasEmOrdem, filtrarPorSinal, resumirFunil, temColunaTemperatura, tonsDaEquipe,
  type FiltroDeSinal, type Temperatura,
} from "@/components/negocios/sinais";
import { useMetaMensal } from "@/components/negocios/meta-mensal";
export type { DealWithRelations } from "@/lib/api/deals";

type ContactRow = Database["public"]["Tables"]["contacts"]["Row"];
type ViewMode = "kanban" | "list" | "forecast";

const VISOES: ViewMode[] = ["kanban", "list", "forecast"];

/** Nome na URL de cada campo de DealFilters. Lista explícita: ver `filtrosDaUrl`. */
const CHAVE_DO_FILTRO: Record<keyof DealFilters, string> = {
  ownerId: "dono",
  minValue: "min",
  maxValue: "max",
  closeDateFrom: "de",
  closeDateTo: "ate",
};

/**
 * Campo a campo, sem espalhar: renomear uma chave de DealFilters passa a dar erro
 * de tipo aqui, em vez de o filtro parar de filtrar em silêncio.
 * Número inválido na URL vira "sem filtro" em vez de NaN, que descartaria tudo.
 */
function filtrosDaUrl(sp: URLSearchParams): DealFilters {
  const num = (k: string) => {
    const v = sp.get(k);
    if (v === null || v === "") return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  return {
    ownerId: sp.get(CHAVE_DO_FILTRO.ownerId) || undefined,
    minValue: num(CHAVE_DO_FILTRO.minValue),
    maxValue: num(CHAVE_DO_FILTRO.maxValue),
    closeDateFrom: sp.get(CHAVE_DO_FILTRO.closeDateFrom) || undefined,
    closeDateTo: sp.get(CHAVE_DO_FILTRO.closeDateTo) || undefined,
  };
}

/**
 * Os chips de sinal ("Atividade atrasada", "Parados há N+ dias") também moram
 * na URL, pelo mesmo motivo dos filtros: voltar do negócio não pode desligá-los.
 * `parados` guarda o NÚMERO de dias -- o chip liga com 7, o link da faixa de
 * indicadores com 14, e os dois são o mesmo filtro.
 */
function sinaisDaUrl(sp: URLSearchParams): FiltroDeSinal {
  const dias = Number(sp.get("parados"));
  return {
    quentes: sp.get("quentes") === "1",
    atrasada: sp.get("atrasada") === "1",
    paradosHa: Number.isInteger(dias) && dias > 0 ? dias : null,
  };
}

/** Painel lateral só onde há largura para ele ao lado do quadro (lg do Tailwind). */
const cabePainel = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(min-width: 1024px)").matches;

export default function Deals() {
  const { orgId } = useOrg();
  const { isAdmin, role } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  // Visão e filtros moram na URL (replace: não empilha histórico a cada clique).
  //
  // Eram useState: recarregar a página ou voltar do detalhe de um negócio
  // devolvia o quadro ao kanban sem filtro, e não dava para mandar o link de
  // "meus negócios acima de 10 mil" para alguém.
  const [searchParams, setSearchParams] = useSearchParams();
  const viewMode: ViewMode = VISOES.includes(searchParams.get("visao") as ViewMode)
    ? (searchParams.get("visao") as ViewMode)
    : "kanban";
  const setViewMode = useCallback((v: ViewMode) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (v === "kanban") next.delete("visao");
      else next.set("visao", v);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  // Memoizado: `filters` é lido por efeitos e pelo filtro do quadro, e um objeto
  // novo a cada render faria ambos reavaliar sem que nada tivesse mudado.
  const filters = useMemo(() => filtrosDaUrl(searchParams), [searchParams]);
  const setFilters = useCallback((f: DealFilters) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const k of Object.values(CHAVE_DO_FILTRO)) next.delete(k);
      for (const [campo, chave] of Object.entries(CHAVE_DO_FILTRO) as [keyof DealFilters, string][]) {
        const v = f[campo];
        if (v !== undefined && v !== "") next.set(chave, String(v));
      }
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const sinais = useMemo(() => sinaisDaUrl(searchParams), [searchParams]);
  const setSinais = useCallback((f: FiltroDeSinal) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (f.quentes) next.set("quentes", "1"); else next.delete("quentes");
      if (f.atrasada) next.set("atrasada", "1"); else next.delete("atrasada");
      if (f.paradosHa !== null) next.set("parados", String(f.paradosHa)); else next.delete("parados");
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  // Ordenação, intervalo, busca e o resumo aberto: também na URL.
  const ordem = ordemDaUrl(searchParams.get("ordem"));
  const sentido = sentidoDaUrl(searchParams.get("sentido"), ordem);
  const intervalo = intervaloDaUrl(searchParams.get("intervalo"));
  const busca = searchParams.get("q") ?? "";
  const resumoAberto = searchParams.get("resumo") === "1";
  const setParametro = useCallback((chave: string, valor: string | null) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (valor === null || valor === "") next.delete(chave);
      else next.set(chave, valor);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  /** O padrão não vai à URL: nem a ordem de sempre, nem o sentido natural da ordem escolhida. */
  const ordenarPor = useCallback((o: OrdemDoFunil, s: Sentido = SENTIDO_PADRAO[o]) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (o === "recentes") next.delete("ordem"); else next.set("ordem", o);
      if (s === SENTIDO_PADRAO[o]) next.delete("sentido"); else next.set("sentido", s);
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  const inicio = inicioDoIntervalo(intervalo);
  const termo = normalizarBusca(busca);
  const listPage = paginaDaUrl(searchParams.get("pagina"));
  const setListPage = (p: number) => setParametro("pagina", paginaParaUrl(p));
  // Filtro novo, página 1: na página 4 de uma lista que encolheu para duas, a
  // tela mostraria "nenhum negócio" com negócios existindo. Pela chave em
  // texto, e não pelo objeto: `filters` é refeito a cada mudança de URL --
  // inclusive as que não são filtro, como abrir o painel de um negócio.
  const chaveDosFiltros = JSON.stringify([filters, busca, intervalo, ordem, sentido, searchParams.get("funil")]);
  const filtrosDeAntes = useRef(chaveDosFiltros);
  useEffect(() => {
    // Só na MUDANÇA: ao voltar de um negócio, a página que está na URL é a que vale.
    if (filtrosDeAntes.current === chaveDosFiltros) return;
    filtrosDeAntes.current = chaveDosFiltros;
    setParametro("pagina", null);
  }, [chaveDosFiltros, setParametro]);

  // Supporting data
  const { data: allStages = [], isLoading: stagesLoading, isError: stagesError, refetch: recarregarEtapas } = usePipelineStages();
  const { data: pipelines = [], isLoading: pipelinesLoading, isError: pipelinesError, refetch: recarregarFunis } = usePipelines();
  const { data: companies = [] } = useCompanies();
  const { data: members = [] } = useMembers();

  // O funil ativo vem da URL (`?funil=`), e cai no padrão quando ausente ou
  // inválido. Era um useState preenchido por efeito: nascia "" e só depois
  // virava o padrão, e trocar de funil não sobrevivia a voltar do negócio.
  const funilDaUrl = searchParams.get("funil");
  const selectedPipeline =
    pipelines.find((p) => p.id === funilDaUrl)?.id
    ?? (pipelines.find((p) => p.is_default) || pipelines[0])?.id
    ?? "";
  // useMemo porque este array é dependência do useEffect abaixo. Sem ele, um
  // array novo a cada render fazia o efeito reavaliar em todo render.
  const pipelineStages = useMemo(
    () => allStages.filter((s) => s.pipeline_id === selectedPipeline),
    [allStages, selectedPipeline],
  );

  const etapasDaLista = useMemo(() => pipelineStages.map((e) => e.id), [pipelineStages]);

  // Kanban + Forecast: todos os negócios (sem paginação). Desligada na lista:
  // ela baixava o funil inteiro, com atividades embutidas, só para não usar.
  const precisaDeTodos = viewMode !== "list";
  const {
    data: allDealsResult = { data: [], count: 0 },
    isLoading: todosCarregando,
    isError: todosFalhou,
    refetch: recarregarTodos,
  } = useDeals({}, { enabled: precisaDeTodos });
  // Lista: paginada no servidor. Só roda na lista (antes, fora dela, repetia a
  // consulta dos "todos" com a mesma chave).
  const {
    data: listDealsResult = { data: [], count: 0 },
    isFetching: listFetching,
    isLoading: listaCarregando,
    isError: listaFalhou,
    error: erroDaLista,
    isSuccess: listaPronta,
    refetch: recarregarLista,
  } = useDeals(
    {
      page: listPage,
      pageSize: DEFAULT_PAGE_SIZE,
      // A lista paginada filtra NO SERVIDOR -- antes ela ignorava os filtros, que
      // só valiam no quadro, e com os chips agora sempre à vista isso seria um
      // filtro anunciado que não filtra. Campo a campo, sem espalhar: renomear
      // uma chave de DealFilters precisa dar erro de tipo aqui.
      etapasDoFunil: etapasDaLista,
      ownerId: filters.ownerId,
      minValue: filters.minValue,
      maxValue: filters.maxValue,
      closeDateFrom: filters.closeDateFrom,
      closeDateTo: filters.closeDateTo,
      criadoDesde: inicio,
      busca: busca || undefined,
      ordem,
      sentido,
    },
    // Espera as etapas: sem elas a primeira página viria com os negócios de todos os funis.
    { enabled: viewMode === "list" && !stagesLoading && !pipelinesLoading },
  );

  useVoltarAPrimeira(listPage, { erro: erroDaLista, vazia: listaPronta && !listFetching && listDealsResult.data.length === 0 }, setListPage);

  /**
   * O PostgREST corta em 1000 linhas sem avisar. A consulta já pede
   * `count: "exact"`, então count > data.length É o sinal de truncamento --
   * sem ele o quadro mostraria um funil menor do que o real e ninguém saberia.
   */
  const truncado = precisaDeTodos && allDealsResult.count > allDealsResult.data.length;

  const listTotalPages = Math.ceil((listDealsResult.count) / DEFAULT_PAGE_SIZE);

  const { mutateAsync: updateDeal } = useUpdateDeal();
  const { mutateAsync: updateStage } = useUpdateDealStage();
  const { mutateAsync: updateStatus } = useUpdateDealStatus();
  const { mutateAsync: batchUpdate } = useBatchUpdateDeals();
  const { mutateAsync: voltarNegocios } = useVoltarNegocios();
  const agir = useAcao();
  const { data: metaMensal } = useMetaMensal();
  const { mutateAsync: criarEtapaNoBanco } = useCriarEtapa();

  // Junção do dono, feita no cliente porque `deals.owner_id` aponta para
  // `auth.users` e não para `profiles` -- sem FK entre as duas, o PostgREST não
  // consegue embutir o perfil.
  //
  // Índice em vez de `.find()` por negócio: varria a lista de membros inteira
  // para cada negócio, duas vezes (lista e kanban).
  const porDono = useMemo(() => indexarPorId(members), [members]);
  const allDeals = useMemo(
    () => allDealsResult.data.map((d) => ({ ...d, owner: (d.owner_id && porDono.get(d.owner_id)) ?? null })),
    [allDealsResult.data, porDono]
  );
  const listDeals = useMemo(
    () => listDealsResult.data.map((d) => ({ ...d, owner: (d.owner_id && porDono.get(d.owner_id)) ?? null })),
    [listDealsResult.data, porDono]
  );
  // Painel da pessoa. O contato vem do embed do próprio negócio, então abrir o
  // painel não custa consulta nenhuma.
  const [contatoNoPainel, setContatoNoPainel] = useState<ContactRow | null>(null);

  /**
   * Estável, porque desce até o card de cada negócio.
   *
   * Era `onDealClick={(d) => navigate(...)}` -- identidade nova a cada render
   * do pai. Com o dnd-kit, arrastar um card faz o quadro renderizar
   * continuamente, e um callback instável obriga TODOS os cards a renderizar
   * junto. `React.memo` no card não adiantaria nada enquanto esta prop mudasse:
   * ele compararia, veria diferente, e renderizaria igual -- pagando a
   * comparação sem pular nada.
   */
  const abrirPagina = useCallback(
    (d: DealWithRelations) => navigate(`/deals/${d.id}`, { state: voltarParaCa() }),
    [navigate],
  );

  /**
   * No quadro, o clique abre o PAINEL ao lado (desktop) e guarda o negócio na
   * URL -- voltar da página do negócio reabre o mesmo painel. Sem largura para
   * o painel, segue para a página, como sempre foi.
   *
   * Sempre a MESMA função: `setSearchParams` troca de identidade a cada mudança da URL, e
   * abrir um negócio muda a URL -- todos os cartões do quadro redesenhavam a cada clique.
   */
  const mudarUrl = useRef(setSearchParams);
  mudarUrl.current = setSearchParams;
  const abrirNegocio = useCallback((d: DealWithRelations) => comLicenca(() => {
    if (!cabePainel()) { navigate(`/deals/${d.id}`, { state: voltarParaCa() }); return; }
    setContatoNoPainel(null);
    mudarUrl.current((prev) => {
      const next = new URLSearchParams(prev);
      next.set("negocio", d.id);
      return next;
    }, { replace: true });
  }), [navigate]);
  const abrirContato = useCallback((c: ContactRow | null) => comLicenca(() => setContatoNoPainel(c)), []);
  const fecharPainel = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("negocio");
      return next;
    }, { replace: true });
  }, [setSearchParams]);
  /** Nota, Ligar e Tarefa do painel: o formulário de atividade mora na página. */
  const registrarNoNegocio = useCallback(
    (d: DealWithRelations, tipo: TipoParaRegistrar) => navigate(`/deals/${d.id}?registrar=${tipo}`, { state: voltarParaCa() }),
    [navigate],
  );

  /**
   * O NEGÓCIO PARA O QUAL ESCREVER, e não um booleano de "modal aberto".
   *
   * Guardar o negócio inteiro é o que permite passar destinatário, contato E
   * negócio para o compositor de uma vez -- e é o que faz o e-mail enviado
   * virar histórico DAQUELE negócio em vez de mensagem solta.
   *
   * `useCallback` porque o card do quadro é `memo`: uma arrow inline aqui teria
   * identidade nova a cada render e faria os 861 cards renderizarem de novo a
   * cada movimento do arraste.
   */
  const [negocioParaEmail, setNegocioParaEmail] = useState<DealWithRelations | null>(null);
  const escreverEmail = useCallback((d: DealWithRelations) => setNegocioParaEmail(d), []);
  /**
   * O formulário: `null` fechado; `{ negocio }` edita; `{ etapa }` cria um novo naquela etapa.
   *
   * Em DUAS partes para a gaveta não trocar de conteúdo enquanto fecha: `formAberto` anima,
   * `form` guarda o que ela estava mostrando.
   */
  const [form, setForm] = useState<{ negocio: DealWithRelations | null; etapa: string | null }>({ negocio: null, etapa: null });
  const [formAberto, setFormAberto] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  /** Os negócios aguardando o motivo da perda: um do cartão, ou a seleção inteira. */
  const [paraPerder, setParaPerder] = useState<string[]>([]);

  // Batch selection
  const [selectedDeals, setSelectedDeals] = useState<Set<string>>(new Set());


  const setSelectedPipeline = useCallback((id: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("funil", id);
      // O painel é de um negócio do funil anterior.
      next.delete("negocio");
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  useAoVivo("deals", orgId, () => void qc.invalidateQueries({ queryKey: dealsKeys.all(orgId!) }));

  // A tela distingue três situações que antes eram uma só.
  //
  // `selectedPipeline` nasce "" e só é preenchido por um useEffect depois de
  // usePipelines resolver, então `pipelineStages` é [] no primeiro render --
  // e o DealsKanban lê [] como "organização sem funil". Resultado: toda entrada
  // em /deals piscava "Nenhum funil configurado", e se a consulta falhasse a
  // mensagem ficava permanente, mandando o usuário configurar algo que já existe.
  const funilCarregando = stagesLoading || pipelinesLoading;
  const funilFalhou = stagesError || pipelinesError;
  const semFunil = !funilCarregando && !funilFalhou && pipelines.length === 0;

  // Open "new deal" sheet from URL param
  // Apply client-side filters to all deals (Kanban/Forecast)
  const passaNosFiltros = (d: DealWithRelations) => {
    if (filters.ownerId && d.owner_id !== filters.ownerId) return false;
    if (filters.minValue !== undefined && (Number(d.value) || 0) < filters.minValue) return false;
    if (filters.maxValue !== undefined && (Number(d.value) || 0) > filters.maxValue) return false;
    // Sem data não está em período nenhum: a lista, filtrada no servidor, já o deixava de fora.
    if (filters.closeDateFrom && (!d.close_date || d.close_date < filters.closeDateFrom)) return false;
    if (filters.closeDateTo && (!d.close_date || d.close_date > filters.closeDateTo)) return false;
    if (!dentroDoIntervalo(d, inicio)) return false;
    return casaComBusca(d, termo);
  };
  // Um Set montado uma vez, e não `pipelineStages.map(...)` DENTRO do filtro --
  // aquilo refazia a lista de etapas para cada negócio.
  //
  // Ganhos e perdidos também passaram a ser DO FUNIL: com as pílulas de funil
  // à vista, "Ganhos" do funil de Renovações mostrando as vendas do outro
  // funil contradiz o número da pílula. O negócio encerrado guarda a etapa em
  // que estava, e é por ela que se sabe o funil. Sem etapa, segue aparecendo
  // em qualquer funil, como antes.
  const etapasDoFunil = new Set(pipelineStages.map((s) => s.id));
  const filteredAllDeals = allDeals.filter(
    (d) => passaNosFiltros(d) && (!d.stage_id || etapasDoFunil.has(d.stage_id)),
  );

  // Abertos por funil, para as pílulas. Mesmos filtros, sem o de funil.
  const funilDaEtapa = new Map(allStages.map((s) => [s.id, s.pipeline_id]));
  const abertosPorFunil = new Map<string, number>();
  if (precisaDeTodos && !todosCarregando) {
    for (const d of allDeals) {
      if (d.status !== "open" || !d.stage_id || !passaNosFiltros(d)) continue;
      const funil = funilDaEtapa.get(d.stage_id);
      if (funil) abertosPorFunil.set(funil, (abertosPorFunil.get(funil) ?? 0) + 1);
    }
  }

  /** O aviso de que a situação ou a etapa mudou, com o caminho de volta. */
  const avisarComVolta = (titulo: string, antes: DealWithRelations[], detalhe = antes.length === 1 ? antes[0].title : undefined) => avisar({
    titulo,
    detalhe,
    acao: antes.length > 0 ? {
      rotulo: "Desfazer",
      aoClicar: () => void agir(() => voltarNegocios(antes), { ok: "Desfeito", erro: "Não foi possível desfazer" }),
    } : undefined,
  });
  /** Como os negócios estão agora, antes da mudança. A lista paginada e o quadro têm caches diferentes. */
  const comoEstao = (ids: string[]) => {
    const conhecidos = new Map<string, DealWithRelations>([...allDeals, ...listDeals].map((d) => [d.id, d]));
    return ids.map((id) => conhecidos.get(id)).filter((d): d is DealWithRelations => !!d);
  };

  // Arraste e trilha do painel passam por aqui.
  const handleDragEnd = async (dealId: string, newStageId: string) => {
    const antes = allDeals.filter((d) => d.id === dealId);
    try {
      await updateStage({ id: dealId, stageId: newStageId });
    } catch {
      return; // O próprio `useUpdateDealStage` devolve o cartão e diz por quê.
    }
    const etapa = allStages.find((s) => s.id === newStageId)?.name ?? "outra etapa";
    if (antes.length === 1) avisarComVolta(antes[0].title, antes, `movido para ${etapa}`);
    else avisarComVolta(`Movido para ${etapa}`, antes);
  };

  /** "+ Nova coluna" (admin): a etapa nova entra depois da última do funil. */
  const criarEtapa = async (nome: string) => {
    const ordenadas = etapasEmOrdem(pipelineStages);
    const ultima = ordenadas[ordenadas.length - 1];
    try {
      await criarEtapaNoBanco({
        pipelineId: selectedPipeline,
        nome,
        ordem: (ultima?.order ?? -1) + 1,
        cor: ultima?.color || COR_PADRAO_DE_ETAPA,
      });
      toast({ title: "Etapa criada", description: nome });
    } catch (e: unknown) {
      toast({ title: "Erro ao criar etapa", description: mensagemErro(e), variant: "destructive" });
      throw e;
    }
  };

  /**
   * `useCallback` pelo mesmo motivo de `abrirNegocio`: a prop desce até o card de cada
   * negócio, e uma identidade nova a cada render obrigaria todos os cards a renderizar
   * junto durante o arraste.
   */
  const abrirEdicao = useCallback((negocio: DealWithRelations) => {
    setForm({ negocio, etapa: null });
    setFormAberto(true);
  }, []);
  const openNew = useCallback((etapa?: string) => {
    setForm({ negocio: null, etapa: etapa ?? null });
    setFormAberto(true);
  }, []);

  const shouldOpenNew = searchParams.get("action") === "new";
  useEffect(() => {
    if (shouldOpenNew && pipelineStages.length > 0) {
      openNew();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("action");
        return next;
      }, { replace: true });
    }
  }, [shouldOpenNew, pipelineStages, openNew, setSearchParams]);

  /** Temperatura escolhida no painel. Mesmo fluxo e mesma mutação da edição. */
  const definirTemperatura = useCallback(async (id: string, temperatura: Temperatura | null) => {
    try {
      await updateDeal({ id, deal: { temperatura } });
    } catch (e: unknown) {
      toast({ title: "Erro ao salvar a temperatura", description: mensagemErro(e), variant: "destructive" });
    }
  }, [updateDeal, toast]);

  const markAsWon = async (dealId: string) => {
    const antes = comoEstao([dealId]);
    try {
      await updateStatus({ id: dealId, status: "won" });
      avisarComVolta("Negócio marcado como ganho", antes);
    } catch (e: unknown) {
      toast({ title: "Erro ao atualizar negócio", description: mensagemErro(e), variant: "destructive" });
    }
  };

  /** Ganho ou perdido por engano: volta a aberto, sem data de fechamento e sem motivo. */
  const reabrir = async (dealId: string) => {
    const antes = comoEstao([dealId]);
    try {
      await updateStatus({ id: dealId, status: "open" });
      avisarComVolta("Negócio reaberto", antes);
    } catch (e: unknown) {
      toast({ title: "Não foi possível reabrir o negócio", description: mensagemErro(e), variant: "destructive" });
    }
  };

  const openLossModal = (dealId: string) => setParaPerder([dealId]);

  const confirmLoss = async (lossReasonId: string | null, lossReasonNote: string | null) => {
    const antes = comoEstao(paraPerder);
    try {
      // `loss_reason_id` carrega a categoria, `loss_reason` só a nota -- sem
      // concatenar. Ver dealsApi.updateStatus.
      if (paraPerder.length === 1) await updateStatus({ id: paraPerder[0], status: "lost", lossReasonId, lossReasonNote });
      else await batchUpdate({ ids: paraPerder, action: "lost", lossReasonId, lossReasonNote });
      avisarComVolta(paraPerder.length === 1 ? "Negócio marcado como perdido" : `${paraPerder.length} negócios marcados como perdidos`, antes);
      setSelectedDeals((sel) => new Set([...sel].filter((id) => !paraPerder.includes(id))));
      setParaPerder([]);
    } catch (e: unknown) {
      toast({ title: "Não foi possível marcar como perdido", description: mensagemErro(e), variant: "destructive" });
      throw e;
    }
  };

  const aplicarEmLote = async (action: "won" | "delete") => {
    const ids = Array.from(selectedDeals);
    const antes = action === "won" ? comoEstao(ids) : [];
    try {
      await batchUpdate({ ids, action });
      setSelectedDeals(new Set());
      setExclusaoEmLote(null);
      const feito = { won: ["marcado como ganho", "marcados como ganhos"], delete: ["excluído", "excluídos"] }[action];
      avisarComVolta(ids.length === 1 ? `Negócio ${feito[0]}` : `${ids.length} negócios ${feito[1]}`, antes);
    } catch (e: unknown) {
      toast({ title: "Não foi possível concluir a ação", description: mensagemErro(e), variant: "destructive" });
    }
  };
  /** Excluir vários apagava na hora, sem perguntar e sem dizer que o histórico ia junto. */
  const [exclusaoEmLote, setExclusaoEmLote] = useState<{ quantos: number; atividades: number } | null>(null);
  const pedirExclusaoEmLote = async () => {
    const ids = Array.from(selectedDeals);
    try {
      setExclusaoEmLote({ quantos: ids.length, atividades: await dealsApi.contarAtividadesDeVarios(ids) });
    } catch (e: unknown) {
      toast({ title: "Não foi possível verificar as atividades", description: mensagemErro(e), variant: "destructive" });
    }
  };
  const acaoEmLote = (action: "won" | "lost" | "delete") => {
    if (action === "delete") void pedirExclusaoEmLote();
    else if (action === "lost") setParaPerder(Array.from(selectedDeals));
    else void aplicarEmLote("won");
  };

  if (!orgId) return <SemOrganizacao />;

  const openDeals = filteredAllDeals.filter((d) => d.status === "open");
  const wonDeals  = filteredAllDeals.filter((d) => d.status === "won");
  const lostDeals = filteredAllDeals.filter((d) => d.status === "lost");
  // A coluna de temperatura existe? Pela chave numa linha lida (ver
  // temColunaTemperatura). Sem ela, chip "Quentes" e campo do formulário somem.
  const comTemperatura = allDeals.some(temColunaTemperatura) || listDeals.some(temColunaTemperatura);

  // Os indicadores contam o que o quadro MOSTRA em colunas: aberto sem etapa
  // não aparece em coluna nenhuma, e somá-lo faria "Em aberto" discordar da
  // soma das colunas e da pílula do funil.
  const agora = Date.now();
  const resumo = resumirFunil({
    abertos: openDeals.filter((d) => d.stage_id && etapasDoFunil.has(d.stage_id)),
    ganhos: wonDeals,
    perdidos: lostDeals,
    etapas: pipelineStages,
    agora,
  });
  // Os chips de sinal estreitam o QUADRO e a previsão, não os indicadores: a
  // faixa continua dizendo o tamanho do funil enquanto se olha só os atrasados.
  const abertosVisiveis = ordenarNegocios(filtrarPorSinal(openDeals, sinais, agora), ordem, sentido);

  // O "Time" do funil: quem tem negócio aberto nele, de quem tem mais para
  // quem tem menos. Os tons saem da equipe inteira, para a mesma pessoa ter a
  // mesma cor em qualquer funil.
  const tons = tonsDaEquipe(members);
  const negociosPorDono = new Map<string, number>();
  for (const d of openDeals) {
    if (d.owner_id && d.stage_id && etapasDoFunil.has(d.stage_id)) {
      negociosPorDono.set(d.owner_id, (negociosPorDono.get(d.owner_id) ?? 0) + 1);
    }
  }
  const timeDoFunil = members
    .filter((m) => negociosPorDono.has(m.id))
    .sort((a, b) => (negociosPorDono.get(b.id)! - negociosPorDono.get(a.id)!)
      || (a.name || "").localeCompare(b.name || "", "pt-BR"));

  const negocioAbertoId = searchParams.get("negocio");
  const negocioAberto = viewMode === "kanban" && negocioAbertoId
    ? allDeals.find((d) => d.id === negocioAbertoId) ?? null
    : null;
  // As etapas do funil DO NEGÓCIO aberto -- um ganho sem etapa, ou um negócio
  // aberto por link, pode não ser do funil ativo.
  const etapasDo = (d: DealWithRelations) => {
    const funil = d.stage_id ? funilDaEtapa.get(d.stage_id) : undefined;
    return funil && funil !== selectedPipeline ? allStages.filter((s) => s.pipeline_id === funil) : pipelineStages;
  };
  const funilDoAberto = negocioAberto?.stage_id ? funilDaEtapa.get(negocioAberto.stage_id) : undefined;
  const etapasDoAberto = negocioAberto ? etapasDo(negocioAberto) : pipelineStages;
  const quadroPronto = !funilCarregando && !funilFalhou && !semFunil && !todosFalhou && !todosCarregando;

  const filtrosAtivos = contarFiltrosAtivos(filters, precisaDeTodos ? sinais : undefined) + (intervalo !== "tudo" ? 1 : 0);
  const sinaisDoPainel = precisaDeTodos ? { ...sinais, quentes: comTemperatura ? sinais.quentes : undefined } : undefined;
  // UMA chamada só: o react-router não encadeia `setSearchParams` seguidos, então limpar
  // filtros e sinais em duas chamadas fazia a segunda ressuscitar o que a primeira tirou.
  const limparTudo = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const k of [...Object.values(CHAVE_DO_FILTRO), "quentes", "atrasada", "parados", "intervalo"]) next.delete(k);
      return next;
    }, { replace: true });
  };

  return (
    <PageShell
      /* Kanban e lista: a página não rola, só a coluna / a tabela (para isso
         precisam de altura definida). Na previsão, que é painel, a página rola. */
      preencherAltura={viewMode !== "forecast"}
      title="Pipeline"
      actions={
        <Button onClick={() => openNew()} disabled={pipelineStages.length === 0}>
          <Plus />Novo negócio
        </Button>
      }
      /*
        UMA BARRA SÓ, igual à das outras listas: o funil e a busca à esquerda; filtros,
        resumo e a forma de ver à direita. O que está filtrado aparece embaixo, em chips.
      */
      toolbar={
        <div className="flex shrink-0 flex-col gap-3">
          <BarraDeFerramentas
            inicio={pipelines.length > 0 && (
              <AbaDeFunis
                funis={pipelines}
                valor={selectedPipeline}
                onChange={setSelectedPipeline}
                contagens={precisaDeTodos && !todosCarregando && !todosFalhou ? abertosPorFunil : undefined}
                linkNovoFunil={isAdmin ? "/settings?aba=pipelines" : undefined}
              />
            )}
            busca={{
              valor: busca,
              onChange: (v) => setParametro("q", v),
              placeholder: "Pesquisar…",
              rotulo: "Pesquisar negócios por título, contato ou empresa",
            }}
            contador={precisaDeTodos
              ? (quadroPronto ? abertosVisiveis.filter((d) => d.stage_id && etapasDoFunil.has(d.stage_id)).length : undefined)
              : (listaCarregando ? undefined : listDealsResult.count)}
          >
            {listFetching && viewMode === "list" && <Loader2 aria-label="Atualizando" className="mx-1 h-4 w-4 animate-spin text-muted-foreground" />}
            {viewMode === "kanban" && timeDoFunil.length > 1 && (
              <span className="mr-3 max-xl:hidden"><TimeDoFunil pessoas={timeDoFunil} tons={tons} /></span>
            )}
            <BotaoTracejado icone={<Filter />} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
              <span className="max-sm:sr-only">Filtros</span>
              {filtrosAtivos > 0 && (
                <span className="rounded-full bg-primary-fill px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">
                  {filtrosAtivos}
                </span>
              )}
            </BotaoTracejado>
            {viewMode === "kanban" && (
              <BotaoTracejado icone={<BarChart3 />} aria-expanded={resumoAberto}
                onClick={() => setParametro("resumo", resumoAberto ? null : "1")}>
                Resumo
              </BotaoTracejado>
            )}
            <MenuExibir<ViewMode, OrdemDoFunil>
              visualizacao={{
                valor: viewMode,
                onChange: setViewMode,
                opcoes: [
                  { valor: "kanban", rotulo: "Quadro", icone: <SquareKanban aria-hidden="true" /> },
                  { valor: "list", rotulo: "Lista", icone: <List aria-hidden="true" /> },
                  { valor: "forecast", rotulo: "Previsão", icone: <LineChart aria-hidden="true" /> },
                ],
              }}
              ordenacao={{
                valor: ordem,
                opcoes: OPCOES_DE_ORDEM.map((o) => [o.valor, o.rotulo]),
                onChange: (o) => ordenarPor(o),
                direcao: { valor: sentido, onChange: (s) => ordenarPor(ordem, s) },
              }}
            />
            {/* Criar funil e editar etapas existem só em Configurações, que é
                aba de admin -- oferecer a quem não pode seria porta fechada. */}
            {isAdmin && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <BotaoDeIcone aria-label="Mais opções do funil" icone={<MoreHorizontal />} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => navigate("/settings?aba=pipelines")}>
                    <Settings2 />Configurar funis e etapas
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </BarraDeFerramentas>
          {!semFunil && filtrosAtivos > 0 && (
            <div role="group" aria-label="Filtros aplicados" className="flex flex-wrap items-center gap-2">
              {intervalo !== "tudo" && (
                <ChipDeFiltro ativo onRemover={() => setParametro("intervalo", null)} rotuloRemover="Remover filtro de criação">
                  Criados em: {OPCOES_DE_INTERVALO.find((o) => o.valor === intervalo)?.rotulo.toLowerCase()}
                </ChipDeFiltro>
              )}
              <ChipsDoFunil
                filtros={filters}
                onFiltros={setFilters}
                membros={members}
                sinais={sinaisDoPainel}
                onSinais={precisaDeTodos ? setSinais : undefined}
                onAbrirFiltros={() => setShowFilters(true)}
                onLimparTudo={limparTudo}
              />
            </div>
          )}
        </div>
      }
    >
      <div className={viewMode === "forecast" ? "min-w-0 space-y-4" : "flex min-h-0 min-w-0 flex-1 flex-col gap-4"}>

      {showFilters && (
        <DealsFilters
          filters={filters}
          onFiltersChange={setFilters}
          members={members}
          criadosEm={{ valor: intervalo, onChange: (v) => setParametro("intervalo", v === "tudo" ? null : v) }}
        >
          {sinaisDoPainel && <SinaisDoFunil sinais={sinaisDoPainel} onSinais={setSinais} />}
        </DealsFilters>
      )}

      {/* O RESUMO DO FUNIL, recolhido por padrão (botão "Resumo"). Precisa do
          funil inteiro carregado: na lista, que é paginada, mediria só a
          página; a previsão tem a própria faixa. */}
      {viewMode === "kanban" && quadroPronto && resumoAberto && (
        <section aria-label="Resumo do funil" className="shrink-0">
          <FaixaDoFunil
            resumo={resumo}
            onVerParados={() => setSinais({ ...sinais, paradosHa: 14 })}
            meta={metaMensal?.coluna ? metaMensal.valor : undefined}
            podeEditarMeta={role === "owner"}
          />
        </section>
      )}

      {/* Falha de consulta de negócios não pode parecer funil vazio. */}
      {precisaDeTodos && todosFalhou && (
        <ErrorState
          titulo="Não foi possível carregar os negócios"
          descricao="A consulta falhou. Nenhum negócio foi alterado."
          onTentarNovamente={() => recarregarTodos()}
        />
      )}
      {precisaDeTodos && todosCarregando && !funilCarregando && <LoadingState linhas={6} />}

      {truncado && !todosFalhou && (
        <BarraDeMensagem tom="atencao">
          Exibindo {formatarNumero(allDealsResult.data.length)} de {formatarNumero(allDealsResult.count)} negócios. Use os filtros para ver os demais.
        </BarraDeMensagem>
      )}

      {/* Carregando, falhou e "não existe" pedem respostas diferentes. */}
      {viewMode !== "list" && funilCarregando && <LoadingState linhas={6} />}
      {viewMode === "kanban" && funilFalhou && (
        <ErrorState titulo="Não foi possível carregar o funil" descricao="Seus negócios continuam salvos." onTentarNovamente={() => { void recarregarEtapas(); void recarregarFunis(); }} />
      )}
      {viewMode === "kanban" && semFunil && (
        <EmptyState
          icone={SquareKanban} titulo="Nenhum funil configurado" descricao="O funil define as etapas por onde cada negócio passa."
          acao={isAdmin ? <Button onClick={() => navigate("/settings?aba=pipelines")}>Criar funil</Button> : undefined}
        />
      )}

      {/*
        A BARRA DE SELEÇÃO EM LOTE, também no quadro.

        Ela morava só dentro de DealsList, então a caixa que o card do kanban
        ganhou marcaria negócios sem nada acontecer -- e uma caixa que marca e
        não leva a ação nenhuma é exatamente o controle morto que o card evita
        no resto. Mesma seleção, mesmas ações, mesmo componente das outras telas.
      */}
      {viewMode === "kanban" && selectedDeals.size > 0 && (
        <BarraDeSelecao
          quantidade={selectedDeals.size}
          substantivo="negócio"
          substantivoPlural="negócios"
          onLimpar={() => setSelectedDeals(new Set())}
        >
          <Button size="sm" variant="outline" onClick={() => acaoEmLote("won")}>
            <Trophy className="text-success" />Ganhos
          </Button>
          <Button size="sm" variant="outline" onClick={() => acaoEmLote("lost")}>
            <XCircle className="text-destructive" />Perdidos
          </Button>
          {isAdmin && (
            <Button size="sm" variant="destructive" onClick={() => acaoEmLote("delete")}>
              <Trash2 />Excluir
            </Button>
          )}
        </BarraDeSelecao>
      )}

      {viewMode === "kanban" && quadroPronto && (
        // Quadro e painel lado a lado. O painel NÃO envolve o quadro: nenhum
        // wrapper de kanban ganha transform/filter (CLAUDE.md), e o painel é
        // irmão, não ancestral.
        // A margem negativa come o respiro de baixo do <main> (28px) e os 10px
        // que o `md:-mt-2.5` da casca subiu: na referência o quadro e o painel
        // vão até a borda da janela, e quem rola é a coluna.
        <div className="flex min-h-0 min-w-0 flex-1 gap-4">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <DealsKanban
              deals={abertosVisiveis}
              tons={tons}
              stages={pipelineStages}
              onDragEnd={handleDragEnd}
              onDealClick={abrirNegocio}
              onOpenPage={abrirPagina}
              openDealId={negocioAberto?.id ?? null}
              onContactClick={abrirContato}
              onAddDeal={openNew}
              onEditDeal={abrirEdicao}
              onMarkWon={markAsWon}
              onMarkLost={openLossModal}
              onComposeEmail={escreverEmail}
              selectedDeals={selectedDeals}
              onSelectionChange={setSelectedDeals}
              onNovaEtapa={isAdmin ? criarEtapa : undefined}
              linkConfigurarEtapas={isAdmin ? "/settings?aba=pipelines" : undefined}
            />
          </div>
          {negocioAberto && (
            <div className="vx-painel-do-quadro hidden min-h-0 w-[380px] shrink-0 lg:flex">
              <PainelDoNegocio
                deal={negocioAberto}
                etapas={etapasDoAberto}
                mediaPorEtapa={funilDoAberto === selectedPipeline ? resumo.mediaPorEtapa : null}
                onTemperatura={definirTemperatura}
                onFechar={fecharPainel}
                onGanho={markAsWon}
                onPerdido={openLossModal}
                onReabrir={reabrir}
                onMudarEtapa={handleDragEnd}
                onEditar={abrirEdicao}
                onEscreverEmail={escreverEmail}
                onRegistrar={registrarNoNegocio}
              />
            </div>
          )}
        </div>
      )}

      {viewMode === "list" && listaFalhou && (
        <ErrorState
          titulo="Não foi possível carregar os negócios"
          descricao="A consulta falhou. Nenhum negócio foi alterado."
          onTentarNovamente={() => recarregarLista()}
        />
      )}
      {/* A lista só é pedida depois do funil: sem isto ela dizia "Nenhum negócio encontrado" enquanto ele não chegava. */}
      {viewMode === "list" && (listaCarregando || funilCarregando) && <LoadingState linhas={8} />}

      {viewMode === "list" && !listaFalhou && !listaCarregando && !funilCarregando && (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <DealsList
            ordem={ordem}
            sentido={sentido}
            onOrdenar={(o) => ordenarPor(o, o === ordem ? (sentido === "asc" ? "desc" : "asc") : undefined)}
            deals={listDeals}
            stages={allStages}
            selectedDeals={selectedDeals}
            onSelectionChange={setSelectedDeals}
            onDealClick={abrirPagina}
            onBatchAction={acaoEmLote}
            canDelete={isAdmin}
          />
          <div className="shrink-0">
            <Paginacao pagina={listPage} totalPaginas={listTotalPages} total={listDealsResult.count} unidade="negócio" onMudar={setListPage} />
          </div>
        </div>
      )}

      {viewMode === "forecast" && !todosFalhou && !todosCarregando && !funilCarregando && (
        <DealsForecast deals={abertosVisiveis} stages={pipelineStages} />
      )}
      </div>

      <ConfirmarExclusao
        aberto={!!exclusaoEmLote}
        titulo={exclusaoEmLote?.quantos === 1 ? "Excluir este negócio?" : `Excluir ${exclusaoEmLote?.quantos} negócios?`}
        onConfirmar={() => aplicarEmLote("delete")}
        onFechar={() => setExclusaoEmLote(null)}
      >
        {exclusaoEmLote && exclusaoEmLote.atividades > 0
          ? `${exclusaoEmLote.atividades} ${pluralizar(exclusaoEmLote.atividades, "atividade")} do histórico também ${exclusaoEmLote.atividades === 1 ? "será apagada" : "serão apagadas"}. Os contatos continuam no CRM. Não dá para desfazer.`
          : "Os contatos continuam no CRM. Não dá para desfazer."}
      </ConfirmarExclusao>

      <FormularioDeNegocio
        aberto={formAberto}
        onFechar={() => setFormAberto(false)}
        negocio={form.negocio}
        etapas={form.negocio ? etapasDo(form.negocio) : pipelineStages}
        etapaInicial={form.etapa}
        comTemperatura={comTemperatura}
      />

      <PerderNegocio quantos={paraPerder.length} onFechar={() => setParaPerder([])} onConfirmar={confirmLoss} />

      {/* Painel da pessoa, sem sair do quadro.
          `onUpdate` invalida negócios TAMBÉM: editar a pessoa muda o subtítulo
          dos cards, e o drawer escreve direto no supabase, fora do react-query --
          sem isto o card continuaria mostrando o nome antigo. */}
      <ContactDrawer
        contact={contatoNoPainel}
        onClose={() => setContatoNoPainel(null)}
        onUpdate={() => {
          qc.invalidateQueries({ queryKey: ["contacts"] });
          qc.invalidateQueries({ queryKey: ["deals"] });
        }}
        companies={companies}
      />

      {/* O COMPOSITOR DO CRM, aberto pelo envelope do card.
          Já vem endereçado e amarrado ao contato e ao negócio, então o envio
          entra no histórico -- que é o que a linha de interação do card lê. */}
      <EmailComposeModal
        open={!!negocioParaEmail}
        onOpenChange={(aberto) => { if (!aberto) setNegocioParaEmail(null); }}
        defaultTo={negocioParaEmail?.contact?.email || ""}
        defaultContactId={negocioParaEmail?.contact_id || undefined}
        defaultDealId={negocioParaEmail?.id}
        onSent={() => {
          setNegocioParaEmail(null);
          // O card mostra a última interação: sem invalidar, o e-mail enviado
          // não apareceria até a próxima recarga.
          qc.invalidateQueries({ queryKey: ["deals"] });
          qc.invalidateQueries({ queryKey: ["activities"] });
        }}
      />
    </PageShell>
  );
}
