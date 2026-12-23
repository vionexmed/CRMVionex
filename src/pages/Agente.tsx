import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useConversaDoAgente } from "@/components/agente/agente";
import { Conversa } from "@/components/agente/Conversa";
import { porDia } from "@/components/agente/por-dia";
import { chaveDasConversas, useConversas } from "@/components/agente/useConversas";
import { ArrowLeft, MessageSquare, Plus, Sparkles, Trash2 } from "@/components/icones";
import { ConfirmarExclusao } from "@/components/padrao";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Button } from "@/components/ui/button";
import { useIaNoPlano } from "@/hooks/queries/useIaLigada";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAcao } from "@/hooks/useAcao";
import { useQueryClient } from "@tanstack/react-query";
import { agenteApi, type ConversaDoAgente } from "@/lib/api/agente";
import { cn } from "@/lib/utils";

const SEM_TITULO = "Nova conversa";

/** O agente em tela cheia: as conversas guardadas à esquerda e a conversa aberta no centro. */
export default function Agente() {
  const ligado = useIaNoPlano();
  const { id, nova, trocar } = useConversaDoAgente();
  const [params, setParams] = useSearchParams();
  const celular = useIsMobile();
  const agir = useAcao();
  const cache = useQueryClient();
  const { data: conversas = [], isPending, isError, refetch } = useConversas(!!ligado);
  const [apagando, setApagando] = useState<ConversaDoAgente | null>(null);
  const [verLista, setVerLista] = useState(false);
  const naUrl = params.get("conversa");
  const grupos = useMemo(() => porDia(conversas, new Date()), [conversas]);

  // O endereço manda quando muda (link salvo, voltar do navegador); depois da primeira resposta, a conversa nova ganha o dela.
  useEffect(() => { if (naUrl) trocar(naUrl); }, [naUrl, trocar]);
  useEffect(() => { if (!nova && !naUrl) setParams({ conversa: id }, { replace: true }); }, [nova, naUrl, id, setParams]);

  if (ligado === false) return <EmptyState className="flex-1" icone={Sparkles} titulo="O agente de IA não faz parte do plano da sua empresa" descricao="Fale com a administração da empresa para ativar." />;

  const comecar = () => { trocar(null); setParams({}); setVerLista(false); };
  const abrir = (c: string) => { setParams({ conversa: c }); setVerLista(false); };
  const titulo = conversas.find((c) => c.id === id)?.titulo ?? SEM_TITULO;
  const apagar = async () => {
    const c = apagando;
    if (c && await agir(() => agenteApi.excluir(c.id), { ok: "Conversa excluída", erro: "Não foi possível excluir" })) {
      if (c.id === id) comecar();
      void cache.invalidateQueries({ queryKey: chaveDasConversas });
      setApagando(null);
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <aside aria-label="Conversas com o agente" className={cn("w-full shrink-0 flex-col border-border bg-card md:flex md:w-64 md:border-r", celular && verLista ? "flex" : "hidden")}>
        <div data-fiel className="shrink-0 p-4 pb-2">
          <h1 className="vx-titulo-tela mb-4">Agente</h1>
          <Button className="w-full" onClick={comecar}><Plus aria-hidden="true" />Nova conversa</Button>
        </div>
        <nav aria-label="Conversas guardadas" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {isError ? <ErrorState titulo="Não foi possível carregar as conversas" onTentarNovamente={() => void refetch()} /> : isPending ? <LoadingState linhas={5} />
            : conversas.length === 0 ? <p className="px-2 py-4 text-sm text-muted-foreground">Suas conversas ficam guardadas aqui. Só você as vê.</p>
            : grupos.map((g) => (
              <section key={g.rotulo} className="mt-3">
                <h2 className="vx-titulo-item px-2 pb-1 !text-xs text-muted-foreground">{g.rotulo}</h2>
                <ul>
                  {g.conversas.map((c) => (
                    <li key={c.id} className="group/conversa relative">
                      <button type="button" onClick={() => abrir(c.id)} aria-current={c.id === id ? "true" : undefined}
                        className={cn("flex min-h-9 w-full items-center rounded-md px-2 pr-9 text-left max-md:pr-12 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-md:min-h-11",
                          c.id === id ? "bg-accent font-semibold text-accent-foreground" : "hover:bg-surface-2")}>
                        <span className="truncate">{c.titulo}</span>
                      </button>
                      <Button variant="ghost" size="icon" aria-label={`Excluir a conversa "${c.titulo}"`} title="Excluir" onClick={() => setApagando(c)}
                        className="absolute inset-y-0 right-0.5 my-auto h-8 w-8 text-muted-foreground opacity-0 focus-visible:opacity-100 group-hover/conversa:opacity-100 max-md:h-11 max-md:w-11 max-md:opacity-100"><Trash2 aria-hidden="true" /></Button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </nav>
      </aside>
      <section aria-label="Conversa" className={cn("min-h-0 min-w-0 flex-1 flex-col bg-background", celular && verLista ? "hidden" : "flex")}>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-4 md:px-6">
          {celular && <Button variant="ghost" size="icon" className="-ml-2 h-11 w-11 shrink-0" aria-label="Ver as conversas" onClick={() => setVerLista(true)}>{conversas.length ? <ArrowLeft aria-hidden="true" /> : <MessageSquare aria-hidden="true" />}</Button>}
          <h2 data-traco={titulo !== SEM_TITULO || undefined} className="vx-titulo-secao min-w-0 truncate">{titulo}</h2>
        </header>
        <Conversa largo />
      </section>
      <ConfirmarExclusao aberto={!!apagando} titulo={`Excluir a conversa "${apagando?.titulo ?? ""}"?`} onConfirmar={apagar} onFechar={() => setApagando(null)}>
        As perguntas e respostas dela somem. O que foi criado no CRM continua.
      </ConfirmarExclusao>
    </div>
  );
}
