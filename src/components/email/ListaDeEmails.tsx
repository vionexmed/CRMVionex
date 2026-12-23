import type { ReactNode } from "react";
import { ChevronDown, Clock, Eye, Importante, Mail, MousePointerClick, PanelLeftClose, PanelLeftOpen, Paperclip, RefreshCw, Search, Star, X } from "@/components/icones";
import { EmptyState, ErrorState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { CaixaDeSelecao } from "@/components/padrao";
import { MenuDeOpcoes } from "@/components/padrao/MenuDeOpcoes";
import { quandoNaLista } from "@/components/atendimento/conversas";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Email } from "@/lib/api/emails";
import { formatarDataHoraCurta, formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { useAosPoucos } from "@/hooks/useAosPoucos";
import { BotaoComDica } from "./BotoesDeAcao";
import { adiado, PASTAS, quandoFoi, rotuloDaPasta, type Pasta } from "./caixa";

/** Quem está do outro lado do e-mail. */
export type NomeDe = (e: Email) => string;

function Linha({ e, nome, previa, ativa, marcada, selecionando, onAbrir, onMarcar, onEstrela }: {
  e: Email; nome: string; previa?: string; ativa: boolean; marcada: boolean; selecionando: boolean;
  onAbrir: () => void; onMarcar: () => void; onEstrela: () => void;
}) {
  const novo = !e.is_read;
  const estrela = !!e.is_starred;
  return (
    <li className={cn("group relative flex items-start gap-3 rounded-md px-2.5 py-2.5 transition-colors", ativa || marcada ? "bg-accent" : "hover:bg-surface-2")}>
      {/* A caixa ocupa o lugar das iniciais, sob o cursor ou enquanto houver seleção. */}
      <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center">
        <Iniciais nome={nome} className={cn("transition-opacity group-hover:opacity-0", ativa && "bg-card", selecionando && "opacity-0")} />
        <span className={cn("absolute inset-0 flex items-center justify-center transition-opacity focus-within:opacity-100 group-hover:opacity-100", selecionando ? "opacity-100" : "opacity-0")}>
          <CaixaDeSelecao cabecalho estado={marcada} onChange={onMarcar} rotulo={`Selecionar e-mail de ${nome}`} />
        </span>
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          {/* O botão cobre a linha inteira; a caixa e a estrela ficam por cima dele. */}
          <button type="button" onClick={onAbrir} aria-current={ativa ? "true" : undefined}
            className={cn("min-w-0 flex-1 truncate text-left text-sm text-foreground outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring", novo && "font-semibold")}>
            {e.direction === "outbound" && "Para: "}{nome}{novo && <span className="sr-only">, não lido</span>}
          </button>
          <time dateTime={quandoFoi(e)} className={cn("shrink-0 text-xs tabular-nums", novo ? "font-semibold text-primary" : "text-muted-foreground")}>{quandoNaLista(quandoFoi(e))}</time>
        </div>
        <p className={cn("truncate text-xs text-foreground", novo && "font-semibold")}>{e.subject || "(sem assunto)"}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <p className="min-w-0 flex-1 truncate">{previa}</p>
          {e.importance === "high" && <span title="Importante"><Importante aria-label="Importante" filled className="h-3.5 w-3.5 text-destructive" /></span>}
          {adiado(e) && <span title={`Adiado até ${formatarDataHoraCurta(e.snoozed_until)}`}><Clock aria-label="Adiado" className="h-3.5 w-3.5" /></span>}
          {!!e.attachments?.length && <span title={`${e.attachments.length} ${pluralizar(e.attachments.length, "anexo")}`}><Paperclip aria-label="Com anexo" className="h-3.5 w-3.5" /></span>}
          {e.direction === "outbound" && e.open_count > 0 && <span title={`Aberto ${e.open_count}x`} className="flex items-center gap-0.5 tabular-nums"><Eye aria-label="Aberto" className="h-3.5 w-3.5" />{e.open_count}</span>}
          {e.direction === "outbound" && e.click_count > 0 && <span title={`${e.click_count} ${pluralizar(e.click_count, "clique")} em links`} className="flex items-center gap-0.5 tabular-nums"><MousePointerClick aria-label="Cliques" className="h-3.5 w-3.5" />{e.click_count}</span>}
          <button type="button" onClick={onEstrela} aria-pressed={estrela} aria-label={estrela ? "Tirar estrela" : "Marcar com estrela"}
            className={cn("relative z-10 rounded outline-none transition-opacity after:absolute after:-inset-2 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
              estrela ? "text-warning" : "hover:text-foreground md:opacity-0 md:group-hover:opacity-100")}>
            <Star aria-hidden="true" filled={estrela} className="h-4 w-4" />
          </button>
        </div>
      </div>
    </li>
  );
}

export function ListaDeEmails({
  emails, total, pasta, onPasta, numeros, nomeDe, previas, aberta, marcados, onAbrir, onMarcar, onMarcarTodos, onEstrela, acoes,
  busca, onBusca, pastasVisiveis, onAlternarPastas, sincronizando, onSincronizar, carregando, erro, onTentarDeNovo, onMostrarMais, className,
}: {
  /** Os que estão na tela; `total` é quantos há na pasta. */
  emails: Email[]; total: number;
  pasta: Pasta; onPasta: (p: Pasta) => void; numeros: Record<Pasta, number>;
  nomeDe: NomeDe; previas: Record<string, string>;
  aberta: string | null; marcados: Set<string>;
  onAbrir: (id: string) => void; onMarcar: (id: string) => void; onMarcarTodos: () => void; onEstrela: (e: Email) => void;
  /** Os botões que valem para os marcados. */
  acoes: ReactNode;
  busca: string; onBusca: (v: string) => void;
  pastasVisiveis: boolean; onAlternarPastas: () => void;
  sincronizando: boolean; onSincronizar: () => void;
  carregando: boolean; erro: boolean; onTentarDeNovo: () => void; onMostrarMais: () => void;
  className?: string;
}) {
  const selecionando = marcados.size > 0;
  const { quantos, fim, falta } = useAosPoucos<HTMLLIElement>(emails.length, 25);
  const rotulo = rotuloDaPasta(pasta);
  return (
    <section aria-label="E-mails" className={cn("min-h-0 min-w-0 flex-col bg-card", className)}>
      <div data-fiel className="space-y-2 px-4 pb-2 pt-3">
        <div className="flex h-8 items-center gap-1">
          {/* Com a coluna de pastas escondida (ou sem espaço para ela), o título vira o menu. */}
          <h2 className={cn("hidden min-w-0 flex-1 truncate text-base font-semibold", pastasVisiveis && "lg:block")}>{rotulo}</h2>
          <div className={cn("min-w-0 flex-1", pastasVisiveis && "lg:hidden")}>
            <MenuDeOpcoes
              rotuloDaLista="Pasta" valor={pasta} onChange={(v) => onPasta(v as Pasta)}
              opcoes={PASTAS.map((p) => ({ valor: p.id, rotulo: p.rotulo, icone: <p.icone aria-hidden="true" className="h-4 w-4" />, detalhe: numeros[p.id] || undefined }))}
              gatilho={
                <button type="button" aria-haspopup="listbox" aria-label={`Pasta: ${rotulo}`}
                  className="-ml-1.5 inline-flex h-8 max-w-full items-center gap-1 rounded-md px-1.5 text-base font-semibold transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11">
                  <span className="truncate">{rotulo}</span><ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              }
            />
          </div>
          <BotaoComDica aria-label={sincronizando ? "Buscando no Gmail" : "Buscar novos no Gmail"} icone={RefreshCw} disabled={sincronizando} className={cn(sincronizando && "[&>svg]:animate-spin")} onClick={onSincronizar} />
          <span className="hidden lg:block">
            <BotaoComDica aria-label={pastasVisiveis ? "Esconder pastas" : "Mostrar pastas"} icone={pastasVisiveis ? PanelLeftClose : PanelLeftOpen} onClick={onAlternarPastas} />
          </span>
        </div>
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -mt-2 h-4 w-4 text-muted-foreground" />
          <input
            type="text" value={busca} onChange={(e) => onBusca(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && busca) { e.preventDefault(); onBusca(""); } }}
            placeholder="Buscar nesta pasta" aria-label="Buscar e-mail"
            className="vx-campo h-control w-full rounded-md bg-card pl-8 pr-8 text-sm text-foreground placeholder:text-muted-foreground max-md:h-11 max-md:text-base"
          />
          {busca && (
            <button type="button" aria-label="Limpar busca" onClick={() => onBusca("")}
              className="absolute right-1 top-1/2 -mt-3 flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex h-8 items-center gap-3 pl-0.5 max-md:h-11">
          {emails.length > 0 && <CaixaDeSelecao cabecalho estado={!selecionando ? false : emails.every((e) => marcados.has(e.id)) ? true : "parcial"} onChange={onMarcarTodos} rotulo="Selecionar todos os e-mails à vista" />}
          <span aria-live="polite" className="min-w-0 flex-1 truncate text-xs tabular-nums text-muted-foreground">
            {selecionando ? `${marcados.size} ${pluralizar(marcados.size, "selecionado")}` : !carregando && !erro && `${formatarNumero(total)} ${pluralizar(total, "e-mail")}`}
          </span>
          {selecionando && <div className="-mr-1 flex shrink-0 items-center">{acoes}</div>}
        </div>
      </div>

      {/* `relative` prende os textos `sr-only`, que são absolutos, a esta rolagem. */}
      <div data-rolagem="emails" className="relative min-h-0 flex-1 overflow-y-auto border-t border-border px-1.5 py-1.5">
        {carregando ? (
          <div role="status" aria-label="Carregando e-mails" className="space-y-1">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 px-2.5 py-2.5">
                <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-4/5" /></div>
              </div>
            ))}
          </div>
        ) : erro ? (
          <ErrorState className="m-3" onTentarNovamente={onTentarDeNovo} />
        ) : emails.length === 0 ? (
          <EmptyState
            icone={PASTAS.find((p) => p.id === pasta)?.icone ?? Mail}
            titulo={busca ? "Nenhum e-mail encontrado" : "Nada por aqui"}
            descricao={busca ? `Nada com “${busca}” nesta pasta.` : pasta === "inbox" ? "Os e-mails trocados com seus contatos aparecem aqui." : undefined}
            acao={busca ? <Button variant="outline" onClick={() => onBusca("")}>Limpar busca</Button> : undefined}
          />
        ) : (
          <>
            <ul>
              {emails.slice(0, quantos).map((e) => (
                <Linha key={e.id} e={e} nome={nomeDe(e)} previa={previas[e.id]} ativa={aberta === e.id} marcada={marcados.has(e.id)} selecionando={selecionando}
                  onAbrir={() => onAbrir(e.id)} onMarcar={() => onMarcar(e.id)} onEstrela={() => onEstrela(e)} />
              ))}
              {falta && <li ref={fim} aria-hidden="true" className="h-px" />}
            </ul>
            {total > emails.length && <Button variant="ghost" className="mx-auto my-2 flex" onClick={onMostrarMais}>Mostrar mais</Button>}
          </>
        )}
      </div>
    </section>
  );
}
