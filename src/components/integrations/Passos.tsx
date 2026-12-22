import type { ReactNode } from "react";

/** Passo a passo numerado dos painéis de integração. */
export function Passos({ passos }: { passos: { titulo: string; detalhe: ReactNode }[] }) {
  return (
    <ol className="space-y-4">
      {passos.map((p, i) => (
        <li key={p.titulo} className="flex items-start gap-3">
          <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-foreground">{i + 1}</span>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold">{p.titulo}</p>
            <div className="space-y-2 text-sm text-muted-foreground">{p.detalhe}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function LinkExterno({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">{children}</a>;
}
