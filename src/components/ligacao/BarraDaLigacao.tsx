import { Maximize2 } from "@/components/icones";
import { BotoesDaLigacao, SituacaoDaLigacao, type AcoesDaLigacao } from "@/components/ligacao/ControlesDaLigacao";
import { Orbe, type Vozes } from "@/components/ligacao/Orbe";
import type { EstadoDaChamada } from "@/components/ligacao/telefone";

/** A ligação minimizada: segue por cima de qualquer tela, inclusive de uma gaveta aberta. */
export function BarraDaLigacao({ chamada, vozes, onAbrir, ...acoes }: { chamada: EstadoDaChamada; vozes: Vozes; onAbrir: () => void } & AcoesDaLigacao) {
  return (
    <section aria-label="Ligação em curso"
      className="vx-ligacao pointer-events-auto fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex w-[min(25rem,calc(100vw-2rem))] items-center gap-1.5 rounded-lg border border-border bg-card p-2.5 shadow-janela md:bottom-6">
      <button type="button" onClick={onAbrir} aria-label={`Abrir a ligação com ${chamada.nome}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Orbe vozes={vozes} chamando={chamada.fase !== "falando"} className="h-9 w-9" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-semibold"><span className="truncate">{chamada.nome}</span><Maximize2 aria-hidden="true" className="hidden h-3.5 w-3.5 shrink-0 md:block text-muted-foreground group-hover:text-foreground" /></span>
        </span>
      </button>
      <SituacaoDaLigacao chamada={{ ...chamada, gravando: false }} className="pr-1 text-xs" />
      <BotoesDaLigacao chamada={chamada} {...acoes} />
    </section>
  );
}
