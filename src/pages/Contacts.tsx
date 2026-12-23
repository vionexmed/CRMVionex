import { useState, useEffect, useMemo } from "react";
import {
  Pagina, BarraDeFerramentas, SeletorTracejado, BotaoTracejado, BotaoDeIcone, TabelaDeCartoes,
  CaixaDeSelecao, CartaoDeRegistro, CelulaDeNome, ConfirmarExclusao, GradeDeRegistros, MenuDeLinha,
  MenuExibir, Pontuacao,
  SeletorComBusca,
} from "@/components/padrao";
import { LoadingState, ErrorState, EmptyState } from "@/components/layout/EstadoDaLista";
import { comLicenca } from "@/lib/ficha-aberta";
import { formatarData, formatarDataPorExtenso, formatarNumero, pluralizar } from "@/lib/formato";
import {
  Bookmark, Download, Filter, LayoutGrid, Loader2, MoreHorizontal, Plus, Table2, Trash2, Upload, UserCheck,
  Users as UsersIcon, X,
} from "@/components/icones";
import { useAoVivo } from "@/hooks/useAoVivo";
import { useOrg } from "@/hooks/useOrg";
import { useContactFromSearch } from "@/hooks/queries/useGlobalSearch";
import { useQueryClient } from "@tanstack/react-query";
import {
  useContacts, useAllContacts, useLastActivities, useDeleteContacts, useCidadesDeContato,
  useUpdateContactsLifecycle, useUpdateContactOwner, contactsKeys,
} from "@/hooks/queries/useContacts";
import { contactsApi } from "@/lib/api/contacts";
import { useAuth } from "@/contexts/AuthContext";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { useMembers } from "@/hooks/queries/useMembers";
import { PAGE_SIZE, type ContactRow } from "@/lib/api/contacts";
import {
  ORIGIN_OPTIONS, PAISES, getContactOrigin, nomeDaCampanha, nomeDaOrigem,
  LIFECYCLE_LABELS, type LifecycleStage,
} from "@/lib/contact-options";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChipDeFiltro } from "@/components/layout/ListaV1";
import {
  EstagioSelo, OrigemSelo, ProximaAtividade, ResponsavelCelula, UltimoContato,
} from "@/components/clientes/CelulasDeCliente";
import {
  ChipDeResponsavel, NovaVisaoDialog, SeletorDeEstagios, textoDosEstagios,
} from "@/components/clientes/FiltrosDeContatos";
import {
  COLUNAS_ESCONDIVEIS, useColunasVisiveis, useVisoesSalvas, type ColunaId, type FiltrosSalvos,
} from "@/components/clientes/preferenciasDeContatos";
import { useProximasAtividades } from "@/components/clientes/useProximasAtividades";
import { useContagensDeContatos } from "@/components/clientes/useContagensDeContatos";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ContactsKanbanByOwner } from "@/components/crm/ContactsKanbanByOwner";
import { useToast } from "@/hooks/use-toast";
import { useAcao } from "@/hooks/useAcao";
import { useAosPoucos } from "@/hooks/useAosPoucos";
import { paginaDaUrl, paginaParaUrl, useBuscaNaUrl, useFichaNaUrl, useOrdenacaoNaUrl, useParametrosDaUrl, useVoltarAPrimeira } from "@/hooks/useParametrosDaUrl";
import { filtrosDaUrl, filtrosParaUrl, SEM_FILTRO, type FiltrosDeContatos } from "@/components/clientes/filtrosDeContatos";
import { vizinhasDe } from "@/components/crm/vizinhas";
import { agruparPor } from "@/lib/utils";
import { useAgente } from "@/components/agente/agente";
import { useListaEstreita } from "@/components/crm/lado";
import { ContactDrawer } from "@/components/crm/ContactDrawer";
import { EscolherTag, TagsEmLinha } from "@/components/clientes/Tags";
import { useMudarTags, useTags } from "@/hooks/queries/useTags";
import { tagsApi, type Tag } from "@/lib/api/tags";
import { ContactCreateModal } from "@/components/crm/ContactCreateModal";
import { CSVImportModal } from "@/components/crm/CSVImportModal";
import { mensagemErro } from "@/lib/erro-supabase";
import type { Database } from "@/integrations/supabase/types";
import { SortHeader } from "@/components/layout/SortHeader";
import { useIsMobile } from "@/hooks/use-mobile";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { exportarCSV } from "@/lib/csv";
import { PREFIXO_ORIGEM_EXATA } from "@/lib/api/contacts";
import { useOrigensDeContato } from "@/hooks/queries/useOrigensDeContato";
import { invalidarPainel } from "@/lib/invalidar-painel";
import { formatarEmail, formatarTelefone, nomeDoContato } from "@/lib/contato-formato";
import { BarraDeFiltros, BarraDeSelecao } from "@/components/layout/BarraDeAcoes";
import { Paginacao } from "@/components/layout/Paginacao";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];

type SortKey = "name" | "email" | "created_at" | "title" | "lifecycle_stage" | "lead_score" | "last_contact";
const COLUNAS_QUE_ORDENAM: readonly SortKey[] = ["name", "email", "created_at", "title", "lifecycle_stage", "lead_score", "last_contact"];
const NOVA_VISAO = "__nova_visao__";
type ViewMode = "table" | "cards" | "owner";
/** `?ver=`. A tabela é o padrão e não vai para a URL. */
const VISAO_DA_URL: Record<string, ViewMode> = { cartoes: "cards", responsavel: "owner" };


/**
 * Selo de ciclo de vida.
 *
 * Substitui o selo por `status`, que mostrava quatro valores ("Lead",
 * "Prospect", "Cliente", "Churned") para seis estágios reais -- lead e
 * "contatado" apareciam iguais, e "em negociação" aparecia como "Prospect".
 *
 * Mesma marcação de Leads.tsx de propósito: a mesma pessoa era descrita em dois
 * vocabulários dependendo da tela em que você a olhasse.
 */
function LifecycleBadge({ stage }: { stage: LifecycleStage | null }) {
  return <EstagioSelo stage={stage} />;
}

/** Selo da origem do contato (de onde veio). */
function OriginBadge({ metadata }: { metadata: unknown }) {
  return <OrigemSelo metadata={metadata} />;
}

export default function Contacts() {
  const { orgId } = useOrg();
  const { isAdmin, user } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const qc = useQueryClient();

  // Busca, filtros, ordem, página e visão moram na URL: voltar da ficha de um negócio
  // devolve a lista como estava, e o link leva o colega à mesma lista.
  const url = useParametrosDaUrl();
  const { params: searchParams, mudar: mudarUrl } = url;
  const termo = searchParams.get("q") ?? "";
  const busca = useBuscaNaUrl(termo, (q) => mudarUrl({ q, pagina: null }));
  const filters = useMemo(() => filtrosDaUrl(searchParams), [searchParams]);
  const { sortKey, sortDir, toggleSort, setSortDir } = useOrdenacaoNaUrl<SortKey>(url, COLUNAS_QUE_ORDENAM, "last_contact");
  const page = paginaDaUrl(searchParams.get("pagina"));
  const setPage = (p: number) => mudarUrl({ pagina: paginaParaUrl(p) });
  const viewMode: ViewMode = VISAO_DA_URL[searchParams.get("ver") ?? ""] ?? "table";
  const setViewMode = (v: ViewMode) => mudarUrl({ ver: Object.keys(VISAO_DA_URL).find((k) => VISAO_DA_URL[k] === v) ?? null });
  const [novaVisaoAberta, setNovaVisaoAberta] = useState(false);
  const celular = useIsMobile();
  /** Exclusão aguardando confirmação, com o que será apagado junto. */
  const [exclusao, setExclusao] = useState<{ ids: string[]; negocios: number; atividades: number } | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const ficha = useFichaNaUrl();
  const recordId = ficha.id;
  /** Com a ficha ao lado ficam as duas primeiras colunas: o resto está na ficha. */
  const { aberto: agenteAoLado } = useAgente();
  const estreita = useListaEstreita(+!!recordId + +agenteAoLado);
  const detail = useContactFromSearch(recordId);
  /** "Editar" no menu da linha abre a ficha já no formulário. */
  const [abrirEditando, setAbrirEditando] = useState<{ id: string } | null>(null);
  useEffect(() => { setAbrirEditando((e) => (e?.id === recordId ? e : null)); }, [recordId]);

  /**
   * As origens que EXISTEM na base, para o filtro deixar de ser lista fixa.
   *
   * Eram quatro buckets cravados. Desde que a importação grava o nome escolhido
   * ("NEXMED 2026", "APROXIMA MED"), o selo da lista mostrava um valor que o
   * filtro não oferecia -- dava para ver a origem e não dava para filtrar por
   * ela, o pior dos dois mundos.
   *
   * A mesma consulta alimenta o seletor de origem da ficha e do cadastro. Em
   * cache: abrir uma ficha não pede a lista de novo, e as duas telas nunca
   * oferecem listas diferentes.
   */
  const { data: origensReais = [] } = useOrigensDeContato();

  /**
   * As cidades oferecidas seguem o ciclo de vida escolhido: em /leads, só as
   * cidades dos leads. Uma cidade já escolhida que não esteja na lista (o
   * estágio mudou, ou a consulta falhou) continua como opção, senão o seletor
   * ficaria em branco com o filtro ainda ativo.
   */
  const { data: cidades = [] } = useCidadesDeContato(filters.lifecycleStages?.length === 1 ? filters.lifecycleStages[0] : undefined);
  const cidadeForaDaLista = !!filters.city && !cidades.some((c) => c.cidade === filters.city);


  // Seleção não pode sobreviver a mudança de página/filtro/busca —
  // senão ações em lote atingem linhas que o usuário não está mais vendo
  useEffect(() => { setSelectedContacts(new Set()); }, [page, termo, filters]);

  useEffect(() => {
    const acao = searchParams.get("action");
    if (acao === "new" || acao === "import") {
      if (acao === "new") setCreateOpen(true); else setCsvOpen(true);
      mudarUrl({ action: null });
    }
  }, [searchParams, mudarUrl]);

  // Server-side query — all filtering, sorting and pagination on Postgres
  const queryParams = {
    page,
    pageSize: PAGE_SIZE,
    search: termo || undefined,
    sortKey,
    sortDir,
    ...filters,
  };
  const {
    data: result,
    isFetching,
    isLoading,
    isError,
    error: erroDaLista,
    isSuccess: listaPronta,
    refetch,
  } = useContacts(queryParams);
  const contacts = result?.data ?? [];
  const { data: lastActivityMap = new Map() } = useLastActivities(contacts.length > 0 && contacts[0].ultimo_contato === undefined);
  const { quantos, fim, falta } = useAosPoucos(contacts.length, 20);
  const totalCount = result?.count ?? 0;
  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  /** Sem nenhuma pontuação na página a coluna seria uma fileira de traços. */
  const temPontuacao = contacts.some((c) => c.lead_score != null);
  const temTags = contacts.some((c) => c.tag_ids?.length);
  const { data: tags = [] } = useTags();
  const mudarTags = useMudarTags();
  // Hook ANTES do retorno antecipado de `!orgId`: hook depois dele quebra a ordem de render.
  const { data: proximas } = useProximasAtividades(orgId, contacts.map((c) => c.id));


  useVoltarAPrimeira(page, { erro: erroDaLista, vazia: listaPronta && !isFetching && contacts.length === 0 }, setPage);

  // Kanban por vendedor precisa de TODOS os contatos, não só a página atual
  const { data: allContactsForKanban = [] } = useAllContacts(
    { search: termo || undefined, ...filters },
    viewMode === "owner"
  );

  // Supporting data (small datasets, cached separately)
  const { data: companies = [] } = useCompanies();
  // Enquanto a ficha é lida, vale a linha que já está na tela: ela abre na hora.
  const linhaDaFicha = recordId ? contacts.find((c) => c.id === recordId) ?? allContactsForKanban.find((c) => c.id === recordId) : undefined;
  const drawerContact: Contact | null = !detail.isError && detail.data?.org_id === orgId && detail.data?.id === recordId
    ? detail.data
    : detail.isPending ? linhaDaFicha ?? null : null;
  /**
   * Empresa por id, em vez de `.find()` dentro do `.map()` das linhas.
   *
   * Com 50 linhas e 200 empresas, aquilo era 10 mil comparações por render --
   * e refazia tudo a cada tecla digitada na busca. O mapa é O(1) por linha e
   * só é reconstruído quando a lista de empresas muda.
   */
  const opcoesDeEmpresa = useMemo(() => companies.map((c) => ({ valor: c.id, rotulo: c.name, busca: c.domain })), [companies]);
  const empresaPorId = useMemo(
    () => new Map(companies.map((co) => [co.id, co])),
    [companies],
  );
  const { data: members = [] } = useMembers();

  // Mutations
  const { mutateAsync: deleteMany } = useDeleteContacts();
  const { mutateAsync: updateLifecycle } = useUpdateContactsLifecycle();
  const { mutateAsync: updateOwner } = useUpdateContactOwner();

  useAoVivo("contacts", orgId, () => void qc.invalidateQueries({ queryKey: contactsKeys.all(orgId!) }));

  const invalidate = () => {
    if (!orgId) return;
    qc.invalidateQueries({ queryKey: contactsKeys.all(orgId) });
    // O PAINEL também. Importar 93 contatos não mexia em "Leads recebidos",
    // porque as consultas dele vivem em chaves outras -- e o número velho na
    // tela fazia parecer que a importação não funcionou.
    invalidarPainel(qc, orgId);
  };

  const { data: contagens } = useContagensDeContatos(orgId, user?.id);

  /** Único caminho para mudar filtro. Filtro novo começa da primeira página. */
  const aplicarFiltros = (patch: Partial<FiltrosDeContatos>) => mudarUrl({ ...filtrosParaUrl(patch), pagina: null });
  const limparTudo = () => { busca.setTexto(""); mudarUrl({ ...SEM_FILTRO, q: null, pagina: null }); };

  const { visoes: visoesSalvas, salvar: salvarVisao, remover: removerVisao } = useVisoesSalvas(orgId);
  const { visivel, alternar: alternarColuna } = useColunasVisiveis(orgId);

  const filtrosDaVisao = (f: FiltrosSalvos) => JSON.stringify(Object.entries(f).filter(([, v]) => v && !(Array.isArray(v) && !v.length)).sort());
  /**
   * A aba ativa é deduzida dos filtros, não guardada à parte -- estado
   * paralelo faria a aba dizer "Todos" com a lista filtrada por outra coisa.
   * "Todos" é o que sobra: estágio extra e responsável não tiram a aba (a
   * referência a mantém acesa com o chip de estágio ligado).
   */
  const visaoAtiva = (() => {
    const { lifecycleStages: e, ownerId: o, semResposta: sem, ...resto } = filters;
    const salva = visoesSalvas.find((v) => filtrosDaVisao(v.filtros) === filtrosDaVisao(filters as FiltrosSalvos) && !sem);
    if (salva) return `salva:${salva.id}`;
    if (sem && !o && !e) return "semresposta";
    if (e?.length === 1 && e[0] === "lead" && !o && !sem && !Object.values(resto).some(Boolean)) return "leads";
    if (!e && o && o === user?.id && !sem && !Object.values(resto).some(Boolean)) return "meus";
    return "todos";
  })();
  const escolherVisao = (v: string) => {
    const limpo: Partial<FiltrosDeContatos> = { lifecycleStages: undefined, ownerId: undefined, semResposta: undefined };
    if (v === "todos") aplicarFiltros(limpo);
    else if (v === "leads") aplicarFiltros({ ...limpo, lifecycleStages: ["lead"] });
    else if (v === "meus") aplicarFiltros({ ...limpo, ownerId: user?.id });
    else if (v === "semresposta") aplicarFiltros({ ...limpo, semResposta: true });
    else if (v.startsWith("salva:")) {
      const salva = visoesSalvas.find((x) => `salva:${x.id}` === v);
      if (salva) aplicarFiltros({
        ...limpo, tagId: undefined, companyId: undefined, origin: undefined, country: undefined, city: undefined,
        createdFrom: undefined, createdTo: undefined, ...salva.filtros,
      });
    }
  };

  /** Um responsável, para um contato ou para a seleção. Desfazer devolve cada um ao dele. */
  const mudarResponsavel = async (ids: string[], ownerId: string | null) => {
    const antes = agruparPor([...contacts, ...allContactsForKanban].filter((c) => ids.includes(c.id)), (c) => c.owner_id ?? null);
    const quem = ids.length === 1 ? "Responsável" : `Responsável de ${ids.length} contatos`;
    const ok = await agir(() => updateOwner({ ids, ownerId }), {
      ok: `${quem} ${ownerId ? "atribuído" : "removido"}`,
      detalhe: ownerId ? nomeDoMembro(ownerId) : undefined,
      erro: "Não foi possível mudar o responsável",
      desfazer: () => Promise.all([...antes].map(([dono, dele]) => updateOwner({ ids: dele, ownerId: dono }))),
    });
    if (ok && ids.length > 1) setSelectedContacts(new Set());
  };
  const handleOwnerChange = (contactId: string, novo: string | null) => mudarResponsavel([contactId], novo);
  /** Todos já têm: escolher de novo tira. Senão, quem não tem ganha. */
  const alternarTag = (tag: Tag) => {
    const ids = [...selectedContacts];
    const sem = contacts.filter((c) => selectedContacts.has(c.id) && !c.tag_ids?.includes(tag.id)).map((c) => c.id);
    const [fazer, voltar, quem] = sem.length ? [tagsApi.por, tagsApi.tirar, sem] as const : [tagsApi.tirar, tagsApi.por, ids] as const;
    void agir(() => mudarTags.mutateAsync(() => fazer(quem, tag.id)), {
      ok: sem.length ? `Tag em ${quem.length} ${quem.length === 1 ? "contato" : "contatos"}` : `Tag tirada de ${quem.length} ${quem.length === 1 ? "contato" : "contatos"}`,
      detalhe: tag.name, erro: "Não foi possível mudar as tags",
      desfazer: () => mudarTags.mutateAsync(() => voltar(quem, tag.id)),
    });
  };
  const nomeDoMembro = (id?: string) => {
    const m = members.find((x) => x.id === id);
    return m?.name || m?.email || "—";
  };

  const allSelected = contacts.length > 0 && contacts.every((c) => selectedContacts.has(c.id));
  const algumaSelecionada = selectedContacts.size > 0;
  const toggleAll = () => {
    if (allSelected) setSelectedContacts(new Set());
    else setSelectedContacts(new Set(contacts.map((c) => c.id)));
  };
  const toggleOne = (id: string) => {
    const next = new Set(selectedContacts);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedContacts(next);
  };

  /**
   * Passo 1: descobrir o que está vinculado antes de tentar apagar.
   *
   * Antes ia direto no DELETE, e o Postgres recusava com violação de chave
   * estrangeira -- `deals.contact_id` e `activities.contact_id` não têm
   * ON DELETE. Pior: o `catch` mostrava "[object Object]", porque o erro do
   * PostgREST é um objeto simples e não passa no `e instanceof Error`. O
   * usuário via que falhou e nada sobre o motivo, com a informação disponível
   * no campo `message`.
   */
  const pedirExclusao = () => pedirExclusaoDe(Array.from(selectedContacts));
  const pedirExclusaoDe = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      // Pergunta SEMPRE. Sem vínculo a exclusão ia direto, e "Excluir" fica no mesmo menu
      // de "Editar": um clique errado apagava a pessoa, sem volta.
      setExclusao({ ids, ...(await contactsApi.contarVinculos(ids)) });
    } catch (e: unknown) {
      toast({ title: "Erro ao verificar vínculos", description: mensagemErro(e), variant: "destructive" });
    }
  };

  const executarExclusao = async (ids: string[], comVinculos: boolean) => {
    try {
      await deleteMany({ ids, comVinculos });
      setSelectedContacts(new Set());
      setExclusao(null);
      toast({ title: `${ids.length} contato${ids.length !== 1 ? "s" : ""} excluído${ids.length !== 1 ? "s" : ""}` });
    } catch (e: unknown) {
      toast({ title: "Erro ao excluir contatos", description: mensagemErro(e), variant: "destructive" });
    }
  };

  /**
   * Move os selecionados no ciclo de vida.
   *
   * Escrevia `status` (coluna legada) e deixava o trigger derivar o ciclo de
   * vida. Com quatro valores para seis estágios, a derivação perde informação:
   * "prospect" virava sempre 'qualified', então aplicar "Prospect" a alguém em
   * negociação o REBAIXAVA sem aviso.
   */
  const batchChangeLifecycle = async (stage: LifecycleStage) => {
    const ids = Array.from(selectedContacts);
    const antes = agruparPor(contacts.filter((c) => selectedContacts.has(c.id)), (c) => c.lifecycle_stage ?? "lead");
    const ok = await agir(() => updateLifecycle({ ids, stage }), {
      ok: ids.length === 1 ? `Contato movido para ${LIFECYCLE_LABELS[stage]}` : `${ids.length} contatos movidos para ${LIFECYCLE_LABELS[stage]}`,
      erro: "Não foi possível mover os contatos",
      desfazer: () => Promise.all([...antes].map(([estagio, deles]) => updateLifecycle({ ids: deles, stage: estagio }))),
    });
    if (ok) setSelectedContacts(new Set());
  };

  const [exporting, setExporting] = useState(false);
  const exportCSV = async () => {
    if (!orgId) return;
    setExporting(true);
    try {
      // Exporta TODOS os contatos com os filtros atuais, não só a página visível
      const allContacts = await contactsApi.listAll(orgId, {
        search: termo || undefined, sortKey, sortDir, ...filters,
      });
      const rows = allContacts.map((c) => {
        const comp = empresaPorId.get((c as Record<string, unknown>).company_id as string);
        return {
          Nome: c.first_name, Sobrenome: c.last_name || "", Email: c.email || "",
          // O CSV leva o dado CRU, não o formatado: exportação existe para
          // reimportar e para cruzar com outro sistema, e máscara atrapalha as duas.
          Telefone: c.phone || "", Cargo: c.title || "", Empresa: comp?.name || "", "Ciclo de vida": LIFECYCLE_LABELS[c.lifecycle_stage ?? "lead"],
          // De onde o contato veio: o mesmo nome que a coluna Origem mostra na
          // tabela (campanha, planilha, evento) e o canal por trás dele.
          Origem: nomeDaCampanha(c.metadata as Record<string, unknown> | null),
          Canal: getContactOrigin(c.metadata as Record<string, unknown> | null).label,
        };
      });
      exportarCSV(rows, "contatos");
      toast({ title: `${rows.length} contatos exportados` });
    } catch (e: unknown) {
      toast({ title: "Erro ao exportar", description: mensagemErro(e), variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  if (!orgId) return <SemOrganizacao />;

  const limparEstagio = () => aplicarFiltros({ lifecycleStages: undefined });
  const rotuloDaOrigem = (o: string) => {
    if (o.startsWith(PREFIXO_ORIGEM_EXATA)) return nomeDaOrigem(o.slice(PREFIXO_ORIGEM_EXATA.length));
    return ORIGIN_OPTIONS.find((x) => x.value === o)?.label ?? nomeDaOrigem(o);
  };
  const periodo = [filters.createdFrom, filters.createdTo].some(Boolean)
    ? `${filters.createdFrom ? formatarData(filters.createdFrom) : "…"} – ${filters.createdTo ? formatarData(filters.createdTo) : "…"}`
    : null;
  const algumFiltro = Object.values(filters).some(Boolean);

  const visoes: { valor: string; rotulo: string; contagem?: number }[] = [
    { valor: "todos", rotulo: "Todos os contatos", contagem: contagens?.todos },
    { valor: "leads", rotulo: "Leads novos", contagem: contagens?.leads },
    { valor: "meus", rotulo: "Meus contatos", contagem: contagens?.meus },
    { valor: "semresposta", rotulo: "Sem resposta há 3+ dias", contagem: contagens?.semResposta ?? undefined },
    ...visoesSalvas.map((v) => ({ valor: `salva:${v.id}`, rotulo: v.nome })),
  ];
  const resumoDoFiltro = [
    filters.lifecycleStages?.length ? `Estágio: ${textoDosEstagios(filters.lifecycleStages)}` : null,
    filters.tagId ? `Tag: ${tags.find((t) => t.id === filters.tagId)?.name ?? "—"}` : null,
    filters.ownerId ? `Responsável: ${nomeDoMembro(filters.ownerId)}` : null,
    filters.companyId ? `Empresa: ${empresaPorId.get(filters.companyId)?.name ?? "—"}` : null,
    filters.origin ? `Origem: ${rotuloDaOrigem(filters.origin)}` : null,
    filters.country ? `País: ${filters.country}` : null,
    filters.city ? `Cidade: ${filters.city.trim()}` : null,
    periodo ? `Período: ${periodo}` : null,
  ].filter(Boolean).join(" · ");
  const colunasDaTabela = (["estagio", "empresa", "origem", "tags", "pontuacao", "responsavel", "ultimoContato", "proximaAtividade"] as const)
    // No celular a linha é nome, e-mail e estágio empilhados: nove colunas em 390px só
    // podiam ser vistas arrastando para o lado.
    .filter((id) => !celular && visivel(id) && (id !== "pontuacao" || temPontuacao) && (id !== "tags" || temTags))
    .slice(0, estreita ? 2 : undefined);


  const opcoesDeVisao = [
    ...visoes.map((v) => ({ valor: v.valor, rotulo: v.rotulo, detalhe: v.contagem != null ? formatarNumero(v.contagem) : undefined })),
    { valor: NOVA_VISAO, rotulo: "Nova visão", icone: <Plus aria-hidden="true" />, separada: true },
  ];
  const opcoesDeOrdenacao: [SortKey, string][] = [
    ["last_contact", "Último contato"],
    ["name", "Nome"],
    ["email", "E-mail"],
    ["lifecycle_stage", "Estágio"],
    ["lead_score", "Pontuação"],
    ["title", "Cargo ou área"],
    ["created_at", "Criado em"],
  ];
  const larguraDaColuna: Record<(typeof colunasDaTabela)[number], string> = {
    estagio: "8rem", empresa: "minmax(9rem,1.2fr)", origem: "minmax(10.5rem,12rem)", tags: "minmax(9rem,13rem)", pontuacao: "6.5rem",
    responsavel: "7rem", ultimoContato: "8rem", proximaAtividade: "minmax(13rem,1.2fr)",
  };
  const colunasDaGrade = celular ? "1rem minmax(0,1fr) 2.75rem" : [
    "1rem", estreita ? "minmax(0,2fr)" : "minmax(14rem,2fr)",
    ...colunasDaTabela.map((id) => (estreita && id !== "estagio" ? "minmax(0,1fr)" : larguraDaColuna[id])),
    ...(estreita ? [] : ["9rem"]), "2.5rem",
  ].join(" ");
  const ordenavel = (rotulo: string, chave: SortKey) => (
    <SortHeader rotulo={rotulo} campo={chave} sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />
  );
  const rotulosDoCabecalho = [
    <CaixaDeSelecao key="sel" cabecalho rotulo="Selecionar todos" estado={allSelected ? true : algumaSelecionada ? "parcial" : false} onChange={toggleAll} />,
    ordenavel("Nome", "name"),
    ...colunasDaTabela.map((id) => ({
      estagio: ordenavel("Estágio", "lifecycle_stage"),
      empresa: "Empresa",
      origem: "Origem",
      tags: "Tags",
      pontuacao: ordenavel("Pontuação", "lead_score"),
      responsavel: "Responsável",
      ultimoContato: ordenavel("Último contato", "last_contact"),
      proximaAtividade: "Próxima atividade",
    })[id]),
    ...(celular || estreita ? [] : [ordenavel("Criado em", "created_at")]),
    "",
  ];
  const vazioOuErro = (
    isLoading ? <LoadingState linhas={5} className="p-3" />
    : isError ? <ErrorState onTentarNovamente={() => refetch()} className="m-3" />
    : (
      <EmptyState
        icone={UsersIcon}
        titulo="Nenhum contato encontrado"
        descricao={
          termo || algumFiltro
            ? "Nenhum resultado para a busca e os filtros atuais."
            : "Cadastre o primeiro contato ou importe uma planilha."
        }
        acao={termo || algumFiltro
          ? <Button variant="outline" size="sm" onClick={limparTudo}>Limpar busca e filtros</Button>
          : (
            <>
              <Button size="sm" onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" />Novo contato</Button>
              <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)}><Upload aria-hidden="true" />Importar planilha</Button>
            </>
          )}
      />
    )
  );

  return (
    <Pagina
      preencher
      titulo="Contatos"
      acao={<Button onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" />Novo contato</Button>}
    >
      {recordId && detail.isPending && !drawerContact && <p role="status" className="text-sm text-muted-foreground">Abrindo contato…</p>}
      {recordId && (detail.isError || (detail.isSuccess && !drawerContact)) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-border pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{detail.isError ? "Não foi possível abrir contato" : "Contato indisponível"}</p>
            <p className="text-xs text-muted-foreground">{detail.isError ? mensagemErro(detail.error) : "O registro foi removido ou você não tem acesso nesta organização."}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>Tentar novamente</Button>
          <Button variant="ghost" size="sm" onClick={ficha.fechar}>Voltar à lista</Button>
        </div>
      )}

      {/* As visões SÃO filtros: cada opção escreve em `filters` (e em ?estagio=),
          e a visão ativa é deduzida dele. Estado paralelo faria o seletor dizer
          "Todos" com um chip de estágio ligado ao lado. */}
      <BarraDeFerramentas
        busca={{ valor: busca.texto, onChange: busca.setTexto, placeholder: "Pesquisar…", rotulo: "Buscar contatos" }}
        contador={totalCount}
      >
        {isFetching && <Loader2 aria-label="Atualizando" className="mx-1 h-4 w-4 animate-spin text-muted-foreground" />}
        <SeletorTracejado
          rotulo={visoes.find((v) => v.valor === visaoAtiva)?.rotulo ?? "Todos os contatos"}
          rotuloDaLista="Visão"
          icone={<Bookmark aria-hidden="true" />}
          opcoes={opcoesDeVisao}
          valor={visaoAtiva}
          onChange={(v) => (v === NOVA_VISAO ? setNovaVisaoAberta(true) : escolherVisao(v))}
        />
        <BotaoTracejado icone={<Filter aria-hidden="true" />} aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
          Filtros
        </BotaoTracejado>
        <MenuExibir<ViewMode, SortKey>
          visualizacao={{
            valor: viewMode,
            onChange: setViewMode,
            opcoes: [
              { valor: "table", rotulo: "Tabela", icone: <Table2 aria-hidden="true" /> },
              { valor: "cards", rotulo: "Cartões", icone: <LayoutGrid aria-hidden="true" /> },
              { valor: "owner", rotulo: "Por responsável", icone: <UserCheck aria-hidden="true" /> },
            ],
          }}
          ordenacao={{
            valor: sortKey, opcoes: opcoesDeOrdenacao, direcao: { valor: sortDir, onChange: setSortDir },
            onChange: (k) => { if (k !== sortKey) toggleSort(k); },
          }}
          colunas={celular || viewMode !== "table" ? undefined : {
            opcoes: COLUNAS_ESCONDIVEIS, visivel: (id) => visivel(id as ColunaId), onAlternar: (id) => alternarColuna(id as ColunaId),
          }}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <BotaoDeIcone aria-label="Importar e exportar" icone={<MoreHorizontal aria-hidden="true" />} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setCsvOpen(true)}><Upload aria-hidden="true" />Importar planilha</DropdownMenuItem>
            {isAdmin && (
              <DropdownMenuItem onSelect={exportCSV} disabled={exporting}><Download aria-hidden="true" />Exportar planilha</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </BarraDeFerramentas>

      {algumFiltro && (
        <div role="group" aria-label="Filtros aplicados" className="flex shrink-0 flex-wrap items-center gap-2">
          {filters.lifecycleStages && (
            <ChipDeFiltro ativo onClick={() => setShowFilters(true)} onRemover={limparEstagio} rotuloRemover="Remover filtro de estágio">
              Estágio: {textoDosEstagios(filters.lifecycleStages)}
            </ChipDeFiltro>
          )}
          {filters.semResposta && (
            <ChipDeFiltro ativo onRemover={() => aplicarFiltros({ semResposta: undefined })} rotuloRemover="Remover filtro de sem resposta">
              Sem resposta há 3+ dias
            </ChipDeFiltro>
          )}
          {filters.tagId && (
            <ChipDeFiltro ativo onRemover={() => aplicarFiltros({ tagId: undefined })} rotuloRemover="Remover filtro de tag">
              Tag: {tags.find((t) => t.id === filters.tagId)?.name ?? "—"}
            </ChipDeFiltro>
          )}
          {filters.ownerId && <ChipDeResponsavel membros={members} valor={filters.ownerId} onChange={(id) => aplicarFiltros({ ownerId: id })} />}
          {filters.companyId && (
            <ChipDeFiltro ativo onRemover={() => aplicarFiltros({ companyId: undefined })} rotuloRemover="Remover filtro de empresa">
              Empresa: {empresaPorId.get(filters.companyId)?.name ?? "—"}
            </ChipDeFiltro>
          )}
          {filters.origin && (
            <ChipDeFiltro ativo onRemover={() => aplicarFiltros({ origin: undefined })} rotuloRemover="Remover filtro de origem">
              Origem: {rotuloDaOrigem(filters.origin)}
            </ChipDeFiltro>
          )}
          {([["country", "País"], ["city", "Cidade"]] as const).map(([key, label]) => filters[key] && (
            <ChipDeFiltro key={key} ativo onRemover={() => aplicarFiltros({ [key]: undefined })} rotuloRemover={`Remover filtro de ${label.toLowerCase()}`}>
              {label}: {filters[key]?.trim()}
            </ChipDeFiltro>
          ))}
          {periodo && (
            <ChipDeFiltro ativo onRemover={() => aplicarFiltros({ createdFrom: undefined, createdTo: undefined })} rotuloRemover="Remover filtro de período">
              Período: {periodo}
            </ChipDeFiltro>
          )}
          {visaoAtiva.startsWith("salva:") && (
            <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => removerVisao(visaoAtiva.slice(6))}>
              <Trash2 />Excluir visão
            </Button>
          )}
        </div>
      )}
      {/* O painel completo. Os chips acima só mostram o que está ligado; para ligar
          algo novo, é aqui. */}
      {showFilters && (
        <BarraDeFiltros>
          {/* Os seis estágios, na ordem do avanço, e VÁRIOS de uma vez. O seletor
              antigo era por `status` (coluna legada, quatro opções) e depois por
              um estágio só; "Lead, Qualificado e Em negociação" juntos -- a fila
              de quem ainda não é cliente -- não tinha como ser pedida. */}
          <div className="space-y-1">
            <Label>Estágio</Label>
            <SeletorDeEstagios valor={filters.lifecycleStages ?? []} onChange={(v) => aplicarFiltros({ lifecycleStages: v })} />
          </div>
          {/* Filtrar por responsável é o que devolve a carteira de cada um
              depois que a base passou a ser da organização inteira. */}
          <div className="space-y-1">
            <Label>Responsável</Label>
            <Select value={filters.ownerId || "all"} onValueChange={(v) => aplicarFiltros({ ownerId: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {tags.length > 0 && (
            <div className="space-y-1">
              <Label>Tag</Label>
              <SeletorComBusca className="w-40" opcoes={tags.map((t) => ({ valor: t.id, rotulo: t.name }))} valor={filters.tagId ?? "none"} aoMudar={(v) => aplicarFiltros({ tagId: v === "none" ? undefined : v })}
                permitirNenhum rotuloNenhum="Todas" textoDaBusca="Buscar tag" textoVazio="Nenhuma tag encontrada." />
            </div>
          )}
          <div className="space-y-1">
            <Label>Empresa</Label>
            <SeletorComBusca className="w-52" opcoes={opcoesDeEmpresa} valor={filters.companyId ?? "none"} aoMudar={(v) => aplicarFiltros({ companyId: v === "none" ? undefined : v })}
              permitirNenhum rotuloNenhum="Todas" textoDaBusca="Buscar empresa" textoVazio="Nenhuma empresa encontrada." />
          </div>
          <div className="space-y-1">
            <Label>Origem</Label>
            <Select value={filters.origin || "all"} onValueChange={(v) => aplicarFiltros({ origin: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {ORIGIN_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                {/* As origens de verdade, depois dos grupos.
                    Os quatro de cima agrupam por padrão de texto; estas são
                    valores literais, e por isso levam prefixo -- uma planilha
                    chamada "manual" cairia no bucket errado sem ele.
                    A contagem ao lado responde "vale filtrar por esta?" antes
                    do clique. */}
                {origensReais.length > 0 && (
                  <div className="my-1 border-t border-border" role="presentation" />
                )}
                {origensReais.map((o) => (
                  <SelectItem key={o.origem} value={`${PREFIXO_ORIGEM_EXATA}${o.origem}`}>
                    {nomeDaOrigem(o.origem)} ({o.contatos})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="contact-country">País</Label>
            <Select value={filters.country || "all"} onValueChange={(v) => aplicarFiltros({ country: v === "all" ? undefined : v })}>
              <SelectTrigger id="contact-country" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os países</SelectItem>
                {PAISES.map((pais) => <SelectItem key={pais} value={pais}>{pais}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {/* A cidade é escolhida entre as que existem na base, com contagem --
              e a contagem bate com o filtro, que compara a cidade inteira. */}
          <div className="space-y-1">
            <Label htmlFor="filtro-cidade">Cidade</Label>
            <Select value={filters.city || "all"} onValueChange={(v) => aplicarFiltros({ city: v === "all" ? undefined : v })}>
              <SelectTrigger id="filtro-cidade" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as cidades</SelectItem>
                {cidadeForaDaLista && <SelectItem value={filters.city!}>{filters.city!.trim()}</SelectItem>}
                {cidades.map((c) => (
                  <SelectItem key={c.cidade} value={c.cidade}>
                    {c.cidade.trim()} ({c.contatos})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Criado de</Label>
            <Input type="date" className="w-36" value={filters.createdFrom ?? ""} onChange={(e) => aplicarFiltros({ createdFrom: e.target.value || undefined })} />
          </div>
          <div className="space-y-1">
            <Label>até</Label>
            <Input type="date" className="w-36" value={filters.createdTo ?? ""} onChange={(e) => aplicarFiltros({ createdTo: e.target.value || undefined })} />
          </div>
          {algumFiltro && (
            <Button variant="ghost" size="sm" className="self-end" onClick={() => mudarUrl({ ...SEM_FILTRO, pagina: null })}>
              <X />Limpar filtros
            </Button>
          )}
        </BarraDeFiltros>
      )}

      {selectedContacts.size > 0 && (
        <BarraDeSelecao
          quantidade={selectedContacts.size}
          substantivo="contato"
          substantivoPlural="contatos"
          onLimpar={() => setSelectedContacts(new Set())}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">Mudar estágio</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {/* "Lead" fica por último e nomeado pelo efeito: é o único
                  item que ANDA PARA TRÁS no ciclo de vida, e devolve a pessoa
                  para a fila de qualificação. Estava misturado aos outros como
                  "Lead", indistinguível de um avanço. */}
              {(["contacted", "qualified", "opportunity", "customer", "disqualified"] as const).map((e) => (
                <DropdownMenuItem key={e} onClick={() => batchChangeLifecycle(e)}>{LIFECYCLE_LABELS[e]}</DropdownMenuItem>
              ))}
              <DropdownMenuItem onClick={() => batchChangeLifecycle("lead")}>
                Devolver para a fila de leads
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <EscolherTag onEscolher={alternarTag} marcadas={tags.filter((t) => contacts.every((c) => !selectedContacts.has(c.id) || c.tag_ids?.includes(t.id))).map((t) => t.id)}>
            <Button size="sm" variant="outline">Tags</Button>
          </EscolherTag>
          {members.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="sm" variant="outline">Mudar responsável</Button></DropdownMenuTrigger>
              <DropdownMenuContent className="max-h-80 overflow-y-auto">
                {members.map((m) => (
                  <DropdownMenuItem key={m.id} onSelect={() => void mudarResponsavel([...selectedContacts], m.id)}>{m.name || m.email}</DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void mudarResponsavel([...selectedContacts], null)}>Ninguém</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {isAdmin && (
            <Button size="sm" variant="destructive" onClick={pedirExclusao}>
              <Trash2 />Excluir
            </Button>
          )}
        </BarraDeSelecao>
      )}

      {viewMode === "table" && (
        <TabelaDeCartoes preencher selecionando={algumaSelecionada} colunas={colunasDaGrade} larguraMinima={celular || estreita ? 0 : colunasDaTabela.length * 130 + 520} rotulo="Contatos">
          <TabelaDeCartoes.Cabecalho rotulos={rotulosDoCabecalho} />
          {contacts.slice(0, quantos).map((c: ContactRow) => {
            const comp = empresaPorId.get((c as Record<string, unknown>).company_id as string);
            const meta = (c as Record<string, unknown>).metadata as Record<string, string> | null;
            const nomeEmpresa = comp?.name || meta?.empresa_manual || "";
            const marcado = selectedContacts.has(c.id);
            const nome = nomeDoContato(c.first_name, c.last_name);
            // Sem a visão no banco `ultimo_contato` não vem; a última atividade
            // registrada é o melhor substituto até a migração subir.
            const ultimo = c.ultimo_contato !== undefined
              ? (c.ultimo_contato ? new Date(c.ultimo_contato) : null)
              : (lastActivityMap.get(c.id) ?? null);
            return (
              <TabelaDeCartoes.Linha key={c.id} selecionada={marcado} aberta={c.id === recordId} onClick={() => ficha.abrir(c.id)}>
                <CaixaDeSelecao rotulo={`Selecionar ${c.first_name}`} estado={marcado} onChange={() => toggleOne(c.id)} />
                <CelulaDeNome
                  nome={nome}
                  apoio={c.email ? formatarEmail(c.email) : c.phone ? formatarTelefone(c.phone) : undefined}
                  detalhe={celular ? <EstagioSelo compacto stage={c.lifecycle_stage} /> : undefined}
                />
                {colunasDaTabela.includes("estagio") && <LifecycleBadge stage={c.lifecycle_stage} />}
                {colunasDaTabela.includes("empresa") && (
                  nomeEmpresa ? <span className="block truncate text-sm">{nomeEmpresa}</span> : <span className="text-muted-foreground">—</span>
                )}
                {colunasDaTabela.includes("origem") && <OriginBadge metadata={(c as Record<string, unknown>).metadata} />}
                {colunasDaTabela.includes("tags") && (
                  c.tag_ids?.length ? <TagsEmLinha ids={c.tag_ids} maximo={1} /> : <span className="text-muted-foreground">—</span>
                )}
                {colunasDaTabela.includes("pontuacao") && (
                  c.lead_score == null
                    ? <span className="text-muted-foreground">—</span>
                    : <Pontuacao valor={c.lead_score} />
                )}
                {colunasDaTabela.includes("responsavel") && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <ResponsavelCelula
                      ownerId={c.owner_id}
                      membros={members}
                      onChange={(novo) => handleOwnerChange(c.id, novo)}
                      rotuloDe={`Responsável por ${nome}`}
                    />
                  </div>
                )}
                {colunasDaTabela.includes("ultimoContato") && <UltimoContato data={ultimo} />}
                {colunasDaTabela.includes("proximaAtividade") && <ProximaAtividade info={proximas?.get(c.id)} />}
                {!celular && !estreita && <span className="block truncate text-muted-foreground">{formatarDataPorExtenso(c.created_at)}</span>}
                <MenuDeLinha
                  rotulo={`Mais ações de ${nome}`}
                  acoes={[
                    { rotulo: "Abrir", onSelect: () => ficha.abrir(c.id) },
                    { rotulo: "Editar", onSelect: () => comLicenca(() => { setAbrirEditando({ id: c.id }); ficha.abrir(c.id); }) },
                    ...(members.length > 0 ? [{
                      rotulo: c.owner_id === user?.id ? "Remover responsável" : "Atribuir a mim",
                      onSelect: () => handleOwnerChange(c.id, c.owner_id === user?.id ? null : user?.id ?? null),
                    }] : []),
                    ...(isAdmin ? [{ rotulo: "Excluir", destrutiva: true, onSelect: () => pedirExclusaoDe([c.id]) }] : []),
                  ]}
                />
              </TabelaDeCartoes.Linha>
            );
          })}
          {falta && <div ref={fim} aria-hidden="true" className="h-px" />}
          {contacts.length === 0 && vazioOuErro}
        </TabelaDeCartoes>
      )}

      {viewMode === "cards" && (
        <GradeDeRegistros>
          {contacts.map((c) => (
            <CartaoDeRegistro key={c.id} onClick={() => ficha.abrir(c.id)}>
              <CelulaDeNome
                nome={nomeDoContato(c.first_name, c.last_name)}
                apoio={c.title || (c.email ? formatarEmail(c.email) : undefined)}
              />
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <LifecycleBadge stage={c.lifecycle_stage} />
                <OriginBadge metadata={(c as Record<string, unknown>).metadata} />
                <TagsEmLinha ids={c.tag_ids} />
              </span>
            </CartaoDeRegistro>
          ))}
          {contacts.length === 0 && <div className="col-span-full">{vazioOuErro}</div>}
        </GradeDeRegistros>
      )}

      {viewMode === "owner" && (
        <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <ContactsKanbanByOwner
          contacts={allContactsForKanban}
          companies={companies}
          members={members}
          onContactClick={(c) => ficha.abrir(c.id)}
          onOwnerChange={handleOwnerChange}
        />
        </div>
      )}

      {viewMode !== "owner" && (
        <div className="shrink-0">
        <Paginacao
          pagina={page}
          totalPaginas={totalPages}
          total={totalCount}
          unidade="contato"
          onMudar={setPage}
        />
        </div>
      )}

      {/* Confirmação nomeando o que será apagado.
          Sem transação no PostgREST: os filhos são apagados antes do contato, e
          se o último passo falhar sobra um contato sem negócios. Por isso a
          contagem aparece aqui, e não um "tem certeza?" genérico. */}
      <ConfirmarExclusao
        aberto={!!exclusao}
        titulo={`Excluir ${exclusao?.ids.length === 1 ? "este contato" : `${exclusao?.ids.length} contatos`}?`}
        rotulo={exclusao && exclusao.negocios + exclusao.atividades > 0 ? "Excluir tudo" : "Excluir"}
        onConfirmar={() => exclusao && executarExclusao(exclusao.ids, exclusao.negocios + exclusao.atividades > 0)}
        onFechar={() => setExclusao(null)}
      >
        {[
          exclusao && exclusao.negocios + exclusao.atividades > 0
            ? `Também serão apagados ${[
                exclusao.negocios > 0 && `${exclusao.negocios} ${pluralizar(exclusao.negocios, "negócio")} (com valor e histórico de etapas)`,
                exclusao.atividades > 0 && `${exclusao.atividades} ${pluralizar(exclusao.atividades, "atividade")}`,
              ].filter(Boolean).join(" e ")}.`
            : null,
          "E-mails e mensagens de WhatsApp ficam guardados, só deixam de estar ligados à pessoa. Não dá para desfazer.",
        ].filter(Boolean).join(" ")}
      </ConfirmarExclusao>

      <NovaVisaoDialog
        aberto={novaVisaoAberta}
        onFechar={() => setNovaVisaoAberta(false)}
        resumo={resumoDoFiltro || "Nenhum filtro ligado: ligue algum antes de salvar a visão."}
        onSalvar={(nome) => {
          if (!algumFiltro) return;
          const { semResposta: _sem, ...guardar } = filters;
          salvarVisao(nome, guardar);
          setNovaVisaoAberta(false);
        }}
      />

      <ContactDrawer
        // A gaveta é a mesma de uma ficha para a outra; muda com quem está logado.
        key={`${user?.id}:${orgId}`}
        contact={drawerContact}
        onClose={ficha.fechar}
        vizinhas={viewMode === "owner" ? undefined : vizinhasDe(contacts.map((c) => c.id), recordId, ficha.abrir)}
        emEdicao={abrirEditando?.id === recordId ? abrirEditando : null}
        onUpdate={invalidate}
        companies={companies}
      />

      <ContactCreateModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={invalidate}
        companies={companies}
      />

      <CSVImportModal
        open={csvOpen}
        onOpenChange={setCsvOpen}
        onImported={invalidate}
        entityType="contacts"
      />
    </Pagina>
  );
}