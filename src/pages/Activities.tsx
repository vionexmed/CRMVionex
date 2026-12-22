import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarClock, CalendarDays, Check, CheckSquare, ChevronDown, List, Plus, Search, Trash2, User } from "@/components/icones";
import { BarraDeSelecao } from "@/components/layout/BarraDeAcoes";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { ChipDeFiltro, VisoesDaLista } from "@/components/layout/ListaV1";
import { Paginacao } from "@/components/layout/Paginacao";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { BarraDeFerramentas, ConfirmarExclusao, MenuExibir, Pagina, SeletorTracejado } from "@/components/padrao";
import { MenuDeOpcoes } from "@/components/padrao/MenuDeOpcoes";
import { CalendarioDeAtividades } from "@/components/atividades/CalendarioDeAtividades";
import { FormularioDeAtividade } from "@/components/atividades/FormularioDeAtividade";
import { TabelaDeAtividades, type LinhaDeAtividade } from "@/components/atividades/TabelaDeAtividades";
import {
  casaComBusca, contarPorPrazo, ordenarAtividades, passaNoPrazo, PRAZOS, PRAZOS_A_VISTA, PRAZOS_NO_MENU, ROTULO_DO_PRAZO, type Prazo,
} from "@/components/atividades/filtros";
import { Button } from "@/components/ui/button";
import { ToastAction } from "@/components/ui/toast";
import { useActivities, useDeleteActivities, useUpdateActivities, useUpdateActivity } from "@/hooks/queries/useActivities";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { useAllContacts } from "@/hooks/queries/useContacts";
import { useDealsPicker } from "@/hooks/queries/useDeals";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import type { Activity, ActivityUpdate } from "@/lib/api/activities";
import { ATIVIDADE_ROTULO, ATIVIDADE_TIPOS, type ActivityType } from "@/lib/atividade-tipos";
import { nomeDoContato } from "@/lib/contato-formato";
import { mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

const POR_PAGINA = 50;

/** O mesmo horário, `dias` depois. Sem prazo, conta a partir de agora. */
function adiar(a: Activity, dias: number): ActivityUpdate {
  const prazo = a.due_date ? new Date(a.due_date) : new Date();
  prazo.setDate(prazo.getDate() + dias);
  return { due_date: prazo.toISOString() };
}

/** Amanhã, no horário em que já estava marcada. */
function paraAmanha(a: Activity): ActivityUpdate {
  const prazo = a.due_date ? new Date(a.due_date) : new Date();
  const amanha = new Date();
  amanha.setDate(amanha.getDate() + 1);
  prazo.setFullYear(amanha.getFullYear(), amanha.getMonth(), amanha.getDate());
  return { due_date: prazo.toISOString() };
}

export default function Activities() {
  const { orgId } = useOrg();
  const { toast } = useToast();
  const agir = useAcao();

  const { data: atividades = [], isLoading: carregando, isError: falhou, refetch } = useActivities();
  const { data: contatos = [] } = useAllContacts();
  const { data: empresas = [] } = useCompanies();
  const { data: negocios = [] } = useDealsPicker();
  const { data: membros = [] } = useMembers();
  const { mutateAsync: atualizar } = useUpdateActivity();
  const { mutateAsync: atualizarVarias, isPending: emLote } = useUpdateActivities();
  const { mutateAsync: excluir } = useDeleteActivities();

  // Os filtros moram na URL: o link leva a mesma lista, e voltar de um negócio não os perde.
  const [params, setParams] = useSearchParams();
  const lido = params.get("prazo") as Prazo;
  const prazo: Prazo = PRAZOS.includes(lido) ? lido : "fazer";
  const tipo = params.get("tipo") as ActivityType | null;
  const responsavel = params.get("responsavel");
  const noCalendario = params.get("ver") === "calendario";
  const mudarUrl = (mudancas: Record<string, string | null>) =>
    setParams((antes) => {
      const depois = new URLSearchParams(antes);
      for (const [chave, valor] of Object.entries(mudancas)) {
        if (valor) depois.set(chave, valor); else depois.delete(chave);
      }
      return depois;
    }, { replace: true });

  const [busca, setBusca] = useState("");
  const termo = useDeferredValue(busca).trim();
  const [pagina, setPagina] = useState(0);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  /** A gaveta: nova (com ou sem dia sugerido) ou a atividade aberta. */
  const [gaveta, setGaveta] = useState<{ aberta: boolean; atividade: Activity | null; dia?: Date }>({ aberta: false, atividade: null });
  // O conteúdo fica enquanto a gaveta desliza para fora: limpá-lo trocava o título no caminho.
  const fecharGaveta = () => setGaveta((g) => ({ ...g, aberta: false }));
  const [exclusao, setExclusao] = useState<Activity[] | null>(null);

  useEffect(() => {
    if (params.get("action") !== "new") return;
    setGaveta({ aberta: true, atividade: null });
    setParams((antes) => { const depois = new URLSearchParams(antes); depois.delete("action"); return depois; }, { replace: true });
  }, [params, setParams]);

  // Seleção não sobrevive a mudança de filtro ou de página: a barra agiria em linhas que
  // ninguém está vendo.
  useEffect(() => { setPagina(0); }, [prazo, tipo, responsavel, termo]);
  useEffect(() => { setSelecionadas(new Set()); }, [prazo, tipo, responsavel, termo, pagina, noCalendario]);

  /** Mapas, e não um `find` por linha: com a base cheia a busca linear travava a digitação. */
  const nomes = useMemo(() => ({
    contato: new Map(contatos.map((c) => [c.id, c])),
    empresa: new Map(empresas.map((e) => [e.id, e.name])),
    negocio: new Map(negocios.map((n) => [n.id, n.title])),
  }), [contatos, empresas, negocios]);

  const linhaDe = (atividade: Activity): LinhaDeAtividade => {
    const contato = atividade.contact_id ? nomes.contato.get(atividade.contact_id) : undefined;
    const empresaId = atividade.company_id ?? contato?.company_id;
    return {
      atividade,
      contato: contato ? nomeDoContato(contato.first_name, contato.last_name) : null,
      empresa: (empresaId && nomes.empresa.get(empresaId)) || null,
      negocio: (atividade.deal_id && nomes.negocio.get(atividade.deal_id)) || null,
    };
  };

  /** Tipo, responsável e busca. As abas contam a partir daqui, e por isso batem com a lista. */
  const recorte = useMemo(() => atividades.filter((a) => {
    if (tipo && a.type !== tipo) return false;
    if (responsavel && a.user_id !== responsavel) return false;
    if (!termo) return true;
    const l = linhaDe(a);
    const contato = a.contact_id ? nomes.contato.get(a.contact_id) : undefined;
    return casaComBusca(termo, a.title, l.contato, contato?.email, l.empresa, l.negocio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [atividades, tipo, responsavel, termo, nomes]);

  const contagem = useMemo(() => contarPorPrazo(recorte), [recorte]);
  const lista = useMemo(() => ordenarAtividades(recorte.filter((a) => passaNoPrazo(a, prazo)), prazo), [recorte, prazo]);
  const totalPaginas = Math.ceil(lista.length / POR_PAGINA);
  /** Concluir a última linha da última página deixava a tela vazia. */
  const paginaAtual = Math.min(pagina, Math.max(0, totalPaginas - 1));
  const naTela = lista.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA);

  if (!orgId) return <SemOrganizacao />;

  const concluir = async (a: Activity) => {
    const reabrir = !!a.completed_at;
    const deuCerto = await agir(
      () => atualizar({ id: a.id, activity: { completed_at: reabrir ? null : new Date().toISOString() } }),
      { erro: "Não foi possível atualizar a atividade" },
    );
    if (!deuCerto) return;
    // A linha some da lista na hora; quem tocou sem querer precisa de um caminho de volta.
    toast({
      title: reabrir ? "Atividade reaberta" : "Atividade concluída",
      description: a.title,
      action: (
        <ToastAction
          altText="Desfazer"
          onClick={() => void agir(
            () => atualizar({ id: a.id, activity: { completed_at: a.completed_at } }), { erro: "Não foi possível desfazer" },
          )}
        >
          Desfazer
        </ToastAction>
      ),
    });
  };

  const mudarSelecionadas = async (feito: string, mudanca: (a: Activity) => ActivityUpdate) => {
    const alvo = naTela.filter((a) => selecionadas.has(a.id));
    const falhas = await atualizarVarias(alvo.map((a) => ({ id: a.id, activity: mudanca(a) })));
    // Só as que falharam continuam marcadas, para tentar de novo.
    setSelecionadas(new Set(falhas.map((f) => f.id)));
    if (falhas.length === 0) toast({ title: `${alvo.length} ${pluralizar(alvo.length, "atividade")} ${pluralizar(alvo.length, feito)}` });
    else toast({ title: `${falhas.length} de ${alvo.length} não foram atualizadas`, description: mensagemErro(falhas[0].erro), variant: "destructive" });
  };

  const confirmarExclusao = async () => {
    if (!exclusao) return;
    const deuCerto = await agir(() => excluir(exclusao.map((a) => a.id)), {
      ok: exclusao.length === 1 ? "Atividade excluída" : `${exclusao.length} atividades excluídas`,
      erro: "Não foi possível excluir",
    });
    if (!deuCerto) return;
    setExclusao(null);
    fecharGaveta();
    setSelecionadas(new Set());
  };

  const limparTudo = () => { setBusca(""); mudarUrl({ prazo: "todas", tipo: null, responsavel: null }); };
  const nomeDoMembro = (id: string) => { const m = membros.find((x) => x.id === id); return m?.name || m?.email || "—"; };
  const abrir = (atividade: Activity) => setGaveta({ aberta: true, atividade });
  const nova = () => setGaveta({ aberta: true, atividade: null });

  return (
    <Pagina preencher titulo="Atividades" acao={<Button onClick={nova}><Plus aria-hidden="true" />Nova atividade</Button>}>
      {!noCalendario && (
        <VisoesDaLista<Prazo>
          rotulo="Visão"
          valor={prazo}
          onChange={(p) => mudarUrl({ prazo: p === "fazer" ? null : p })}
          visoes={PRAZOS_A_VISTA.map((p) => ({
            valor: p, rotulo: ROTULO_DO_PRAZO[p], contagem: contagem[p], tom: p === "atrasadas" && contagem[p] > 0 ? "alerta" : "normal",
          }))}
          extra={(
            <MenuDeOpcoes
              rotuloDaLista="Mais visões"
              valor={prazo}
              onChange={(p) => mudarUrl({ prazo: p })}
              opcoes={PRAZOS_NO_MENU.map((p) => ({ valor: p, rotulo: ROTULO_DO_PRAZO[p], detalhe: contagem[p] }))}
              gatilho={(
                <button
                  type="button"
                  aria-current={PRAZOS_NO_MENU.includes(prazo) ? "page" : undefined}
                  className="vx-aba flex min-h-10 items-center gap-1 whitespace-nowrap rounded px-0.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {PRAZOS_NO_MENU.includes(prazo) ? ROTULO_DO_PRAZO[prazo] : "Mais"}
                  <ChevronDown aria-hidden="true" className="h-3 w-3" />
                </button>
              )}
            />
          )}
        />
      )}

      <BarraDeFerramentas
        busca={{ valor: busca, onChange: setBusca, placeholder: "Pesquisar…", rotulo: "Buscar atividades" }}
        contador={noCalendario ? recorte.length : lista.length}
      >
        <SeletorTracejado
          rotulo="Tipo" icone={<CheckSquare aria-hidden="true" />} valor={tipo ?? ""}
          opcoes={[{ valor: "", rotulo: "Todos os tipos" }, ...ATIVIDADE_TIPOS.map((t) => ({ valor: t, rotulo: ATIVIDADE_ROTULO[t] }))]}
          onChange={(v) => mudarUrl({ tipo: v })}
        />
        <SeletorTracejado
          rotulo="Responsável" icone={<User aria-hidden="true" />} valor={responsavel ?? ""}
          opcoes={[{ valor: "", rotulo: "Toda a equipe" }, ...membros.map((m) => ({ valor: m.id, rotulo: m.name || m.email || "Sem nome" }))]}
          onChange={(v) => mudarUrl({ responsavel: v })}
        />
        <MenuExibir<"lista" | "calendario", never>
          visualizacao={{
            valor: noCalendario ? "calendario" : "lista",
            onChange: (v) => mudarUrl({ ver: v === "lista" ? null : v }),
            opcoes: [
              { valor: "lista", rotulo: "Lista", icone: <List aria-hidden="true" /> },
              { valor: "calendario", rotulo: "Calendário", icone: <CalendarDays aria-hidden="true" /> },
            ],
          }}
        />
      </BarraDeFerramentas>

      {(tipo || responsavel) && (
        <div role="group" aria-label="Filtros aplicados" className="flex shrink-0 flex-wrap items-center gap-2">
          {tipo && (
            <ChipDeFiltro ativo rotuloRemover="Remover filtro de tipo" onRemover={() => mudarUrl({ tipo: null })}>
              Tipo: {ATIVIDADE_ROTULO[tipo] ?? tipo}
            </ChipDeFiltro>
          )}
          {responsavel && (
            <ChipDeFiltro ativo rotuloRemover="Remover filtro de responsável" onRemover={() => mudarUrl({ responsavel: null })}>
              Responsável: {nomeDoMembro(responsavel)}
            </ChipDeFiltro>
          )}
        </div>
      )}

      {selecionadas.size > 0 && (
        <BarraDeSelecao quantidade={selecionadas.size} substantivo="atividade" onLimpar={() => setSelecionadas(new Set())}>
          <Button size="sm" variant="outline" disabled={emLote} onClick={() => void mudarSelecionadas("concluída", (a) => ({ completed_at: a.completed_at ?? new Date().toISOString() }))}>
            <Check />Concluir
          </Button>
          <Button size="sm" variant="outline" disabled={emLote} onClick={() => void mudarSelecionadas("adiada", (a) => adiar(a, 1))}>
            <CalendarClock />Adiar 1 dia
          </Button>
          <Button size="sm" variant="outline" disabled={emLote} onClick={() => void mudarSelecionadas("adiada", (a) => adiar(a, 7))}>
            <CalendarClock />Adiar 1 semana
          </Button>
          <Button size="sm" variant="destructive" disabled={emLote} onClick={() => setExclusao(naTela.filter((a) => selecionadas.has(a.id)))}>
            <Trash2 />Excluir
          </Button>
        </BarraDeSelecao>
      )}

      <div className="flex min-h-0 flex-1 flex-col">
        {/* Erro ANTES de vazio: consulta que falhou devolve lista vazia, e "nenhuma atividade"
            seria afirmar o que a tela não sabe. */}
        {carregando ? <LoadingState linhas={8} />
          : falhou ? (
            <ErrorState descricao="As atividades não puderam ser carregadas. Nenhum dado foi alterado." onTentarNovamente={() => void refetch()} />
          ) : noCalendario ? (
            <CalendarioDeAtividades atividades={recorte} onAbrir={abrir} onCriar={(dia) => setGaveta({ aberta: true, atividade: null, dia })} />
          ) : lista.length > 0 ? (
            <TabelaDeAtividades
              linhas={naTela.map(linhaDe)}
              prazo={prazo}
              membros={membros}
              selecionadas={selecionadas}
              onSelecionar={(id) => setSelecionadas((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; })}
              onSelecionarTodas={() => setSelecionadas((s) => (naTela.every((a) => s.has(a.id)) ? new Set() : new Set(naTela.map((a) => a.id))))}
              onConcluir={(a) => void concluir(a)}
              onAbrir={abrir}
              onAdiar={(a) => void agir(() => atualizar({ id: a.id, activity: paraAmanha(a) }), { ok: "Adiada para amanhã", detalhe: a.title, erro: "Não foi possível adiar" })}
              onExcluir={(a) => setExclusao([a])}
            />
          ) : atividades.length === 0 ? (
            <EmptyState
              icone={CheckSquare} titulo="Nenhuma atividade ainda"
              descricao="Registre uma ligação, reunião ou nota para começar o histórico."
              acao={<Button size="sm" onClick={nova}><Plus />Nova atividade</Button>}
            />
          ) : (
            <EmptyState
              icone={termo ? Search : CheckSquare}
              titulo={termo ? `Nada com “${termo}” em ${ROTULO_DO_PRAZO[prazo].toLowerCase()}` : `Nada em ${ROTULO_DO_PRAZO[prazo].toLowerCase()}`}
              descricao={tipo || responsavel ? "Há filtros de tipo ou responsável ligados." : undefined}
              acao={<Button variant="outline" size="sm" onClick={limparTudo}>Ver todas ({atividades.length})</Button>}
            />
          )}
      </div>

      {!noCalendario && (
        <div className="shrink-0">
          <Paginacao pagina={paginaAtual} totalPaginas={totalPaginas} total={lista.length} unidade="atividade" onMudar={setPagina} />
        </div>
      )}

      <FormularioDeAtividade
        aberto={gaveta.aberta} onFechar={fecharGaveta} atividade={gaveta.atividade} dia={gaveta.dia}
        contatos={contatos} negocios={negocios} empresas={empresas} onExcluir={(a) => setExclusao([a])}
      />
      <ConfirmarExclusao
        aberto={!!exclusao}
        titulo={exclusao?.length === 1 ? `Excluir “${exclusao[0].title}”?` : `Excluir ${exclusao?.length} atividades?`}
        onConfirmar={confirmarExclusao}
        onFechar={() => setExclusao(null)}
      >
        {exclusao?.length === 1 ? "Ela sai" : "Elas saem"} do histórico do contato e do negócio. Não dá para desfazer.
      </ConfirmarExclusao>
    </Pagina>
  );
}
