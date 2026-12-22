import type { ReactNode } from "react";
import { ChevronDown, Inbox, Instagram, Mail, MessageSquare, Search, User, X, type TipoIcone } from "@/components/icones";
import { EmptyState, ErrorState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { SegmentedControl } from "@/components/layout/SegmentedControl";
import { MenuDeOpcoes } from "@/components/padrao/MenuDeOpcoes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ROTULO_CANAL, type CanalAtendimento } from "@/lib/api/atendimento";
import { formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { prefixoDaUltima, quandoNaLista, rotuloDaConversa, textoDaMensagem, type Conversa, type Fila, type Filtro } from "./conversas";

export const ICONE_CANAL: Record<CanalAtendimento, TipoIcone> = { email: Mail, whatsapp: MessageSquare, instagram: Instagram };

/** Iniciais do nome; sem nome, uma silhueta. As "iniciais" de um telefone eram "(9". */
export function Avatar({ conversa, tamanho, destaque, className }: { conversa: Conversa; tamanho: "md" | "lg"; destaque?: boolean; className?: string }) {
  if (conversa.contato?.nome || conversa.canal === "email" || conversa.contato?.instagram_username) {
    return <Iniciais nome={rotuloDaConversa(conversa).replace(/^@/, "")} tamanho={tamanho} destaque={destaque} className={className} />;
  }
  return (
    <span aria-hidden="true" className={cn("inline-flex shrink-0 items-center justify-center rounded-full", tamanho === "lg" ? "h-10 w-10" : "h-8 w-8",
      destaque ? "bg-accent text-accent-foreground" : "bg-secondary text-neutral", className)}>
      <User className="h-5 w-5" />
    </span>
  );
}

function LinhaDaConversa({ c, previa, ativa, eu, nomes, onAbrir }: { c: Conversa; previa?: string; ativa: boolean; eu: string | null; nomes: Record<string, string>; onAbrir: () => void }) {
  const nome = rotuloDaConversa(c);
  const Icone = ICONE_CANAL[c.canal];
  const nova = c.nao_lidas > 0;
  const texto = c.canal === "email" ? previa || c.ultimo_assunto || "Sem assunto" : textoDaMensagem(c.ultima).texto;
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-current={ativa ? "true" : undefined}
      className={cn(
        "relative flex w-full items-start gap-3 rounded-md px-2.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        ativa ? "bg-accent" : "hover:bg-surface-2",
      )}
    >
      <Avatar conversa={c} tamanho="lg" destaque={ativa} className={ativa ? "bg-card" : undefined} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={cn("min-w-0 flex-1 truncate text-sm text-foreground", nova && "font-semibold")}>{nome}</span>
          <span className={cn("shrink-0 text-xs tabular-nums", nova ? "font-semibold text-primary" : "text-muted-foreground")}>{quandoNaLista(c.ultima.created_at)}</span>
        </span>
        {c.canal === "email" && c.ultimo_assunto && (
          <span className={cn("block truncate text-xs text-foreground", nova && "font-semibold")}>{c.ultimo_assunto}</span>
        )}
        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          {/* O canal pela FORMA do ícone, com o nome para leitor de tela e na dica:
              só cor deixaria sem a informação quem não a distingue. */}
          <span title={ROTULO_CANAL[c.canal]} className="flex shrink-0">
            <Icone aria-hidden="true" className="h-3.5 w-3.5" /><span className="sr-only">{ROTULO_CANAL[c.canal]}</span>
          </span>
          <span className="min-w-0 flex-1 truncate">{prefixoDaUltima(c.ultima, eu, nomes)}{texto}</span>
          {nova && (
            <span className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary-fill px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">
              {c.nao_lidas > 99 ? "99+" : c.nao_lidas}<span className="sr-only"> não lidas</span>
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

const FILAS: Record<Fila, string> = {
  todas: "Todas as conversas", minhas: "Minhas conversas", "sem-responsavel": "Sem responsável",
  "nao-lidas": "Não lidas", aguardando: "Aguardando resposta",
};

export function ListaDeConversas({
  conversas, previas, contagens, eu, nomes, selecionada, onAbrir, filtro, onFiltro, fila, onFila, busca, onBusca, onLimpar,
  carregando, erro, onTentarDeNovo, aviso, className,
}: {
  conversas: Conversa[];
  previas: Record<string, string>;
  contagens: Record<Fila, number>;
  /** Quem está olhando, e o nome de cada pessoa da equipe. */
  eu: string | null;
  nomes: Record<string, string>;
  selecionada: string | null;
  onAbrir: (key: string) => void;
  filtro: Filtro;
  onFiltro: (f: Filtro) => void;
  fila: Fila;
  onFila: (f: Fila) => void;
  busca: string;
  onBusca: (v: string) => void;
  onLimpar: () => void;
  carregando: boolean;
  erro: boolean;
  onTentarDeNovo: () => void;
  aviso: ReactNode;
  className?: string;
}) {
  const filtrando = !!busca.trim() || filtro !== "todos" || fila !== "todas";
  return (
    <aside aria-label="Conversas" className={cn("min-h-0 min-w-0 flex-col bg-card", className)}>
      <div className="space-y-3 px-4 pb-3 pt-3">
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 -mt-2 h-4 w-4 text-muted-foreground" />
          <input
            type="text" value={busca} onChange={(e) => onBusca(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && busca) { e.preventDefault(); onBusca(""); } }}
            placeholder="Buscar pessoa ou mensagem" aria-label="Buscar conversa"
            className="vx-campo h-control w-full rounded-md bg-card pl-8 pr-8 text-sm text-foreground placeholder:text-muted-foreground max-md:h-11 max-md:text-base"
          />
          {busca && (
            <button type="button" aria-label="Limpar busca" onClick={() => onBusca("")}
              className="absolute right-1 top-1/2 -mt-3 flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <SegmentedControl<Filtro>
          rotuloGrupo="Canal" valor={filtro} onChange={onFiltro} compactoNoCelular={false}
          className="w-full [&>button]:flex-1 [&>button]:px-1.5 max-md:[&>button]:min-h-9"
          opcoes={[{ valor: "todos", rotulo: "Todos" }, { valor: "email", rotulo: "E-mail" }, { valor: "whatsapp", rotulo: "WhatsApp" }, { valor: "instagram", rotulo: "Instagram" }]}
        />
        <div className="flex items-center justify-between">
          <MenuDeOpcoes
            rotuloDaLista="Fila" valor={fila} onChange={(v) => onFila(v as Fila)}
            opcoes={(Object.keys(FILAS) as Fila[]).map((f) => ({ valor: f, rotulo: FILAS[f], detalhe: contagens[f], separada: f === "nao-lidas" }))}
            gatilho={
              <button type="button" aria-haspopup="listbox"
                className="-ml-1.5 inline-flex h-8 items-center gap-1 rounded-md px-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-9 max-md:text-sm">
                {FILAS[fila]}<ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            }
          />
          {!carregando && !erro && <span aria-live="polite" className="text-xs tabular-nums text-muted-foreground">{formatarNumero(conversas.length)} {pluralizar(conversas.length, "conversa")}</span>}
        </div>
        {aviso}
      </div>

      {/* `relative` não é enfeite: os textos `sr-only` são absolutos, e sem um pai
          posicionado eles escapavam desta rolagem e davam altura à página. Qualquer
          foco programado (abrir um diálogo) rolava a tela inteira para cima. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto border-t border-border px-1.5 py-1.5">
        {/* Ordem obrigatória: erro ANTES de vazio. Consulta que falhou volta vazia, e
            dizer "nenhuma conversa" aí é afirmar um fato que a tela não conhece. */}
        {carregando ? (
          <div role="status" aria-label="Carregando conversas" className="space-y-1">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 px-2.5 py-2.5">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-4/5" /></div>
              </div>
            ))}
          </div>
        ) : erro ? (
          <ErrorState className="m-3" onTentarNovamente={onTentarDeNovo} />
        ) : conversas.length === 0 ? (
          <div>
            <EmptyState
              icone={Inbox}
              titulo={filtrando ? "Nenhuma conversa aqui" : "Nenhuma conversa ainda"}
              descricao={filtrando ? "Nada corresponde à busca e aos filtros atuais." : "Quando alguém escrever por e-mail, WhatsApp ou Instagram, a conversa aparece aqui."}
            />
            {filtrando && (
              <div className="-mt-4 flex justify-center">
                <Button variant="outline" size="sm" onClick={onLimpar}>Limpar filtros</Button>
              </div>
            )}
          </div>
        ) : (
          <ul className="space-y-px">
            {conversas.map((c) => (
              <li key={c.key}>
                <LinhaDaConversa c={c} previa={previas[c.ultima.id]} ativa={c.key === selecionada} eu={eu} nomes={nomes} onAbrir={() => onAbrir(c.key)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
