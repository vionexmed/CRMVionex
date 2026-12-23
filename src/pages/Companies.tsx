import { useEffect, useState, useMemo } from "react";
import {
  Pagina, BarraDeFerramentas, BotaoTracejado, BotaoDeIcone, CaixaDeSelecao, CartaoDeRegistro, ConfirmarExclusao,
  GradeDeRegistros, MenuExibir,
} from "@/components/padrao";
import { useAuth } from "@/contexts/AuthContext";
import { useAoVivo } from "@/hooks/useAoVivo";
import { useOrg } from "@/hooks/useOrg";
import { useCompanyFromSearch } from "@/hooks/queries/useGlobalSearch";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { ChipDeFiltro, Iniciais } from "@/components/layout/ListaV1";
import { ResponsavelCelula } from "@/components/clientes/CelulasDeCliente";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Building2 as Building2Icon, Download, Filter, LayoutGrid, MoreHorizontal, Plus, Table2, Trash2, Upload, X,
} from "@/components/icones";
import { mensagemErro } from "@/lib/erro-supabase";
import { useToast } from "@/hooks/use-toast";
import { paginaDaUrl, paginaParaUrl, useBuscaNaUrl, useFichaNaUrl, useOrdenacaoNaUrl, useParametrosDaUrl } from "@/hooks/useParametrosDaUrl";
import { vizinhasDe } from "@/components/crm/vizinhas";
import { CompanyDrawer } from "@/components/crm/CompanyDrawer";
import { CompanyCreateModal } from "@/components/crm/CompanyCreateModal";
import { CSVImportModal } from "@/components/crm/CSVImportModal";
import { useAosPoucos } from "@/hooks/useAosPoucos";
import { Paginacao } from "@/components/layout/Paginacao";
import type { Database } from "@/integrations/supabase/types";
import { useQueryClient } from "@tanstack/react-query";
import { companiesApi } from "@/lib/api/companies";
import { useCompanies, useDeleteCompanies, companiesKeys } from "@/hooks/queries/useCompanies";
import { useMembers } from "@/hooks/queries/useMembers";
import { SortHeader } from "@/components/layout/SortHeader";
import { LoadingState, ErrorState, EmptyState } from "@/components/layout/EstadoDaLista";
import { formatarData, formatarMoedaInteira, pluralizar } from "@/lib/formato";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { exportarCSV } from "@/lib/csv";
import { BarraDeFiltros, BarraDeSelecao } from "@/components/layout/BarraDeAcoes";
import { cn } from "@/lib/utils";

type Company = Database["public"]["Tables"]["companies"]["Row"];

type SortKey = "name" | "domain" | "industry" | "size" | "revenue" | "created_at";
const COLUNAS_QUE_ORDENAM: readonly SortKey[] = ["name", "domain", "industry", "size", "revenue", "created_at"];
type ViewMode = "table" | "cards";
const PAGE_SIZE = 50;

interface CompanyFilters {
  industry?: string;
  size?: string;
  ownerId?: string;
}

export default function Companies() {
  const { orgId } = useOrg();
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  // `isLoading` e `isError` existiam e eram DESCARTADOS: a página
  // desestruturava só `data`. Enquanto a consulta rodava, a tabela mostrava
  // "Nenhuma empresa encontrada" -- e mostrava o mesmo se a consulta falhasse.
  // Três situações, uma resposta só, e a errada nas duas primeiras.
  const { data: companies = [], isLoading: carregando, isError: falhou, refetch } = useCompanies();
  const { data: members = [] } = useMembers();
  const excluirEmpresas = useDeleteCompanies();

  // Busca, filtros, ordem, página e visão moram na URL: voltar devolve a lista como estava.
  const url = useParametrosDaUrl();
  const { params: searchParams, mudar: mudarUrl } = url;
  const busca = useBuscaNaUrl(searchParams.get("q") ?? "", (q) => mudarUrl({ q, pagina: null }));
  const search = busca.texto.trim();
  const viewMode: ViewMode = searchParams.get("ver") === "cartoes" ? "cards" : "table";
  const setViewMode = (v: ViewMode) => mudarUrl({ ver: v === "cards" ? "cartoes" : null });
  const { sortKey, sortDir, toggleSort, setSortDir } = useOrdenacaoNaUrl<SortKey>(url, COLUNAS_QUE_ORDENAM, "created_at");
  const setPage = (p: number) => mudarUrl({ pagina: paginaParaUrl(p) });
  const filters = useMemo<CompanyFilters>(() => ({
    industry: searchParams.get("segmento") ?? undefined,
    size: searchParams.get("porte") ?? undefined,
    ownerId: searchParams.get("responsavel") ?? undefined,
  }), [searchParams]);
  const setFilters = (f: CompanyFilters) => mudarUrl({ segmento: f.industry, porte: f.size, responsavel: f.ownerId, pagina: null });
  const algumFiltro = Object.values(filters).some(Boolean);
  const limparTudo = () => { busca.setTexto(""); mudarUrl({ q: null, segmento: null, porte: null, responsavel: null, pagina: null }); };
  const [showFilters, setShowFilters] = useState(false);
  const [selectedCompanies, setSelectedCompanies] = useState<Set<string>>(new Set());
  /** Exclusão aguardando confirmação, com o que está ligado às empresas. */
  const [exclusao, setExclusao] = useState<{ ids: string[]; contatos: number; negocios: number } | null>(null);


  const [createOpen, setCreateOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const ficha = useFichaNaUrl();
  const recordId = ficha.id;
  const detail = useCompanyFromSearch(recordId);
  // Enquanto a ficha é lida, vale a linha que já está na lista: ela abre na hora.
  const drawerCompany: Company | null = !detail.isError && detail.data?.org_id === orgId && detail.data?.id === recordId
    ? detail.data
    : recordId && detail.isPending ? companies.find((c) => c.id === recordId) ?? null : null;

  useEffect(() => {
    const acao = searchParams.get("action");
    if (acao === "new" || acao === "import") {
      if (acao === "new") setCreateOpen(true); else setCsvOpen(true);
      mudarUrl({ action: null });
    }
  }, [searchParams, mudarUrl]);

  useAoVivo("companies", orgId, () => void qc.invalidateQueries({ queryKey: companiesKeys.all(orgId!) }));

  const invalidate = () => {
    if (orgId) qc.invalidateQueries({ queryKey: companiesKeys.all(orgId) });
  };

  // Get unique industries for filter
  const industries = useMemo(() => {
    return [...new Set(companies.map((c) => c.industry).filter(Boolean))] as string[];
  }, [companies]);

  const filtered = useMemo(() => {
    return companies.filter((c) => {
      const s = [c.name, c.domain, c.industry].filter(Boolean).join(" ").toLowerCase();
      if (search && !s.includes(search.toLowerCase())) return false;
      if (filters.industry && c.industry !== filters.industry) return false;
      if (filters.size && c.size !== filters.size) return false;
      if (filters.ownerId && c.owner_id !== filters.ownerId) return false;
      return true;
    });
  }, [companies, search, filters]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name": cmp = a.name.localeCompare(b.name); break;
        case "domain": cmp = (a.domain || "").localeCompare(b.domain || ""); break;
        case "industry": cmp = (a.industry || "").localeCompare(b.industry || ""); break;
        case "size": cmp = (a.size || "").localeCompare(b.size || ""); break;
        case "revenue": cmp = (Number(a.revenue) || 0) - (Number(b.revenue) || 0); break;
        case "created_at": cmp = (a.created_at || "").localeCompare(b.created_at || ""); break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  /** A página pedida na URL pode não existir mais: a lista encolheu, ou o link é antigo. */
  const page = Math.min(paginaDaUrl(searchParams.get("pagina")), Math.max(0, totalPages - 1));
  const paginated = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);


  // Seleção não sobrevive a mudança de página ou filtro: a exclusão em lote atingiria
  // empresas que ninguém está vendo.
  useEffect(() => { setSelectedCompanies(new Set()); }, [page, search, filters]);

  const { quantos, fim, falta } = useAosPoucos<HTMLTableRowElement>(paginated.length, 20);
  const allSelected = paginated.length > 0 && paginated.every((c) => selectedCompanies.has(c.id));
  const toggleAll = () => {
    if (allSelected) setSelectedCompanies(new Set());
    else setSelectedCompanies(new Set(paginated.map((c) => c.id)));
  };
  const toggleOne = (id: string) => {
    const next = new Set(selectedCompanies);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedCompanies(next);
  };

  const pedirExclusao = async (ids: string[]) => {
    try {
      setExclusao({ ids, ...(await companiesApi.contarVinculos(ids)) });
    } catch (e) {
      toast({ title: "Não foi possível verificar o que está ligado", description: mensagemErro(e), variant: "destructive" });
    }
  };
  const executarExclusao = async () => {
    if (!exclusao) return;
    try {
      const quantas = await excluirEmpresas.mutateAsync(exclusao.ids);
      setExclusao(null);
      setSelectedCompanies(new Set());
      if (quantas === 0) toast({ title: "Nenhuma empresa foi excluída", description: "Só administradores podem excluir empresas.", variant: "destructive" });
      else toast({ title: quantas === 1 ? "Empresa excluída" : `${quantas} empresas excluídas` });
    } catch (e) {
      toast({ title: "Não foi possível excluir", description: mensagemErro(e), variant: "destructive" });
    }
  };

  const exportCSV = () => {
    const rows = sorted.map((c) => ({
      Nome: c.name, Domínio: c.domain || "", Segmento: c.industry || "",
      Tamanho: c.size || "", Receita: c.revenue || "", Website: c.website || "",
    }));
    // Escrevia sem BOM e sem escapar aspas: o Excel abria com acento quebrado
    // ("Indústria" virava "IndÃºstria"), e uma empresa chamada
    // `Silva "Móveis" Ltda` deslocava todas as colunas da linha.
    exportarCSV(rows, "empresas");
    toast({ title: `${rows.length} empresas exportadas` });
  };

  const ordenacoes: [SortKey, string][] = [
    ["name", "Empresa"], ["domain", "Domínio"], ["industry", "Segmento"], ["size", "Tamanho"],
    ["revenue", "Receita"], ["created_at", "Criado em"],
  ];

  if (!orgId) return <SemOrganizacao />;

  return (
    <Pagina
      preencher
      titulo="Empresas"
      acao={
        <Button onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />Nova empresa
        </Button>
      }
    >
      {recordId && detail.isPending && !drawerCompany && <p role="status" className="shrink-0 text-sm text-muted-foreground">Abrindo empresa…</p>}
      {recordId && (detail.isError || (detail.isSuccess && !drawerCompany)) && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{detail.isError ? "Não foi possível abrir empresa" : "Empresa indisponível"}</p>
            <p className="text-xs text-muted-foreground">{detail.isError ? mensagemErro(detail.error) : "O registro foi removido ou você não tem acesso nesta organização."}</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>Tentar novamente</Button>
          <Button variant="ghost" size="sm" onClick={ficha.fechar}>Voltar à lista</Button>
        </div>
      )}

      <BarraDeFerramentas
        busca={{ valor: busca.texto, onChange: busca.setTexto, placeholder: "Pesquisar…", rotulo: "Buscar empresas" }}
        contador={filtered.length}
      >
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
            ],
          }}
          ordenacao={{
            valor: sortKey, opcoes: ordenacoes, direcao: { valor: sortDir, onChange: setSortDir },
            onChange: (k) => { if (k !== sortKey) toggleSort(k); },
          }}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <BotaoDeIcone aria-label="Importar e exportar" icone={<MoreHorizontal aria-hidden="true" />} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setCsvOpen(true)}><Upload aria-hidden="true" />Importar planilha</DropdownMenuItem>
            <DropdownMenuItem onSelect={exportCSV}><Download aria-hidden="true" />Exportar planilha</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </BarraDeFerramentas>
      {algumFiltro && (
        <div role="group" aria-label="Filtros aplicados" className="flex shrink-0 flex-wrap items-center gap-2">
          {filters.industry && (
            <ChipDeFiltro ativo onRemover={() => setFilters({ ...filters, industry: undefined })} rotuloRemover="Remover filtro de segmento">
              Segmento: {filters.industry}
            </ChipDeFiltro>
          )}
          {filters.size && (
            <ChipDeFiltro ativo onRemover={() => setFilters({ ...filters, size: undefined })} rotuloRemover="Remover filtro de tamanho">
              Tamanho: {filters.size}
            </ChipDeFiltro>
          )}
          {filters.ownerId && (
            <ChipDeFiltro ativo onRemover={() => setFilters({ ...filters, ownerId: undefined })} rotuloRemover="Remover filtro de responsável">
              Responsável: {members.find((m) => m.id === filters.ownerId)?.name || members.find((m) => m.id === filters.ownerId)?.email || "—"}
            </ChipDeFiltro>
          )}
        </div>
      )}

      {showFilters && (
        <BarraDeFiltros>
          <div className="space-y-1">
            <Label>Segmento</Label>
            <Select value={filters.industry || "all"} onValueChange={(v) => setFilters({ ...filters, industry: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Tamanho</Label>
            <Select value={filters.size || "all"} onValueChange={(v) => setFilters({ ...filters, size: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="1-10">1 a 10</SelectItem>
                <SelectItem value="11-50">11 a 50</SelectItem>
                <SelectItem value="51-200">51 a 200</SelectItem>
                <SelectItem value="201-500">201 a 500</SelectItem>
                <SelectItem value="500+">500+</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Responsável</Label>
            <Select value={filters.ownerId || "all"} onValueChange={(v) => setFilters({ ...filters, ownerId: v === "all" ? undefined : v })}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {algumFiltro && (
            <Button variant="ghost" size="sm" className="self-end" onClick={() => setFilters({})}>
              <X />Limpar filtros
            </Button>
          )}
        </BarraDeFiltros>
      )}

      {selectedCompanies.size > 0 && (
        <BarraDeSelecao
          quantidade={selectedCompanies.size}
          substantivo="empresa"
          substantivoPlural="empresas"
          onLimpar={() => setSelectedCompanies(new Set())}
        >
          {/* Só admin exclui: é a regra do banco, e oferecer a quem não pode seria porta fechada. */}
          {isAdmin && (
            <Button size="sm" variant="destructive" onClick={() => void pedirExclusao([...selectedCompanies])}>
              <Trash2 />Excluir
            </Button>
          )}
        </BarraDeSelecao>
      )}

      <div className="flex min-h-0 flex-1 flex-col">
      {carregando && <LoadingState linhas={8} />}

      {!carregando && falhou && (
        <ErrorState
          descricao="A lista de empresas não pôde ser carregada. Nenhum dado foi alterado."
          onTentarNovamente={() => refetch()}
        />
      )}

      {!carregando && !falhou && filtered.length === 0 && (
        <EmptyState
          icone={Building2Icon}
          titulo={companies.length > 0 ? "Nenhuma empresa encontrada" : "Nenhuma empresa cadastrada"}
          descricao={companies.length > 0 ? "Nenhum resultado para a busca e os filtros atuais." : "Cadastre a primeira empresa ou importe uma planilha."}
          acao={companies.length > 0
            ? <Button variant="outline" size="sm" onClick={limparTudo}>Limpar busca e filtros</Button>
            : (
              <>
                <Button size="sm" onClick={() => setCreateOpen(true)}><Plus />Nova empresa</Button>
                <Button variant="outline" size="sm" onClick={() => setCsvOpen(true)}><Upload />Importar planilha</Button>
              </>
            )}
        />
      )}

      {!carregando && !falhou && filtered.length > 0 && viewMode === "table" && (
        <div data-rolagem="tabela" className="vx-table min-h-0 overflow-auto" data-selecionando={selectedCompanies.size > 0 || undefined}>
          <Table containerClassName="overflow-visible">
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead className="w-12"><CaixaDeSelecao cabecalho rotulo="Selecionar todas" estado={allSelected ? true : selectedCompanies.size > 0 ? "parcial" : false} onChange={toggleAll} /></TableHead>
                <TableHead><SortHeader rotulo="Empresa" campo="name" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
                <TableHead className="hidden sm:table-cell"><SortHeader rotulo="Domínio" campo="domain" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
                <TableHead className="hidden md:table-cell"><SortHeader rotulo="Segmento" campo="industry" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
                <TableHead className="vx-col-folga hidden lg:table-cell"><SortHeader rotulo="Tamanho" campo="size" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
                <TableHead className="vx-col-folga hidden lg:table-cell"><SortHeader rotulo="Receita" campo="revenue" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
                <TableHead className="vx-col-folga hidden md:table-cell w-[140px]">Responsável</TableHead>
                <TableHead className="vx-col-folga hidden md:table-cell"><SortHeader rotulo="Criado em" campo="created_at" sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} /></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.slice(0, quantos).map((c) => (
                <TableRow key={c.id} data-state={selectedCompanies.has(c.id) ? "selected" : undefined} aria-current={c.id === recordId || undefined} className={cn("cursor-pointer", c.id === recordId && "vx-linha-aberta")} onClick={() => ficha.abrir(c.id)}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <CaixaDeSelecao rotulo={`Selecionar ${c.name}`} estado={selectedCompanies.has(c.id)} onChange={() => toggleOne(c.id)} />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Iniciais nome={c.name} forma="empresa" />
                      <div className="min-w-0">
                        {/* Botão, e não só a linha clicável: é por ele que o teclado abre a ficha. */}
                        <button type="button" className="rounded text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{c.name}</button>
                        {(c.industry || c.domain) && <p className="truncate text-xs text-muted-foreground sm:hidden">{[c.industry, c.domain].filter(Boolean).join(" · ")}</p>}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{c.domain || "—"}</TableCell>
                  <TableCell className="hidden md:table-cell">{c.industry || "—"}</TableCell>
                  <TableCell className="vx-col-folga hidden text-muted-foreground lg:table-cell">{c.size || "—"}</TableCell>
                  <TableCell className="vx-col-folga hidden tabular-nums lg:table-cell">{c.revenue ? formatarMoedaInteira(Number(c.revenue)) : "—"}</TableCell>
                  <TableCell className="vx-col-folga hidden md:table-cell" onClick={(e) => e.stopPropagation()}>
                    <ResponsavelCelula ownerId={c.owner_id} membros={members} rotuloDe={`Responsável por ${c.name}`} />
                  </TableCell>
                  <TableCell className="vx-col-folga hidden whitespace-nowrap tabular-nums text-muted-foreground md:table-cell">
                    {c.created_at ? formatarData(c.created_at) : "—"}
                  </TableCell>
                </TableRow>
              ))}
              {falta && <tr ref={fim} aria-hidden="true" />}
            </TableBody>
          </Table>
        </div>
      )}

      {!carregando && !falhou && filtered.length > 0 && viewMode === "cards" && (
        <GradeDeRegistros>
          {paginated.map((c) => (
            <CartaoDeRegistro key={c.id} onClick={() => ficha.abrir(c.id)}>
              <span className="flex min-w-0 items-center gap-3">
                <Iniciais nome={c.name} forma="empresa" tamanho="lg" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{c.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{c.industry || c.domain || "Sem segmento"}</span>
                </span>
              </span>
              <span className="flex min-w-0 items-baseline justify-between gap-3">
                <span className="truncate text-xs text-muted-foreground">{c.industry ? c.domain : null}</span>
                {!!c.revenue && <span className="shrink-0 font-semibold tabular-nums">{formatarMoedaInteira(Number(c.revenue))}</span>}
              </span>
            </CartaoDeRegistro>
          ))}
        </GradeDeRegistros>
      )}

      </div>

      <div className="shrink-0">
        <Paginacao
          pagina={page}
          totalPaginas={totalPages}
          total={sorted.length}
          unidade="empresa"
          onMudar={setPage}
        />
      </div>

      <ConfirmarExclusao
        aberto={!!exclusao}
        titulo={exclusao?.ids.length === 1 ? "Excluir esta empresa?" : `Excluir ${exclusao?.ids.length} empresas?`}
        onConfirmar={executarExclusao}
        onFechar={() => setExclusao(null)}
      >
        {exclusao && exclusao.contatos + exclusao.negocios > 0
          ? `${[
              exclusao.contatos > 0 && `${exclusao.contatos} ${pluralizar(exclusao.contatos, "contato")}`,
              exclusao.negocios > 0 && `${exclusao.negocios} ${pluralizar(exclusao.negocios, "negócio")}`,
            ].filter(Boolean).join(" e ")} continuam no CRM, só deixam de estar ligados à empresa. Não dá para desfazer.`
          : "Não dá para desfazer."}
      </ConfirmarExclusao>

      <CompanyDrawer key={`${user?.id}:${orgId}`} company={drawerCompany} onClose={ficha.fechar} onUpdate={invalidate}
        vizinhas={vizinhasDe(paginated.map((c) => c.id), recordId, ficha.abrir)} />
      <CompanyCreateModal open={createOpen} onOpenChange={setCreateOpen} onCreated={invalidate} />
      <CSVImportModal open={csvOpen} onOpenChange={setCsvOpen} onImported={invalidate} entityType="companies" />
    </Pagina>
  );
}
