import { cn } from "@/lib/utils";
import { GATILHO, type ModeloDeFluxo } from "./catalogo";

/** Os fluxos prontos para começar. Os do Instagram mostram, pelo ícone, com o que começam. */
export function ModelosDeFluxo({ modelos, escolher, ocupado, className }: { modelos: readonly ModeloDeFluxo[]; escolher: (m: ModeloDeFluxo) => void; ocupado?: boolean; className?: string }) {
  return (
    <ul className={cn("grid gap-2", className)}>
      {modelos.map((m) => {
        const g = m.fluxo.gatilho && GATILHO[m.fluxo.gatilho.tipo], Icone = g?.icone;
        return (
          <li key={m.id}>
            <button type="button" disabled={ocupado} onClick={() => escolher(m)}
              className="flex h-full w-full items-start gap-3 rounded-lg border border-border bg-card p-3 text-left outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
              {Icone && <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-md", g.cor)}><Icone aria-hidden="true" filled className="h-5 w-5" /></span>}
              <span className="min-w-0"><span className="vx-titulo-item block">{m.nome}</span><span className="mt-0.5 block text-sm text-muted-foreground">{m.descricao}</span></span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
