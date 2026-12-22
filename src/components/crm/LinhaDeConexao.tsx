import type { ReactNode } from "react";
import type { TipoIcone } from "@/components/icones";

/** Uma coisa conectada (número, servidor, conta) e o que dá para fazer com ela. */
export function LinhaDeConexao({ icone: Icone, titulo, detalhe, children }: {
  icone: TipoIcone;
  titulo: string;
  detalhe?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-row flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border p-3">
      <Icone aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-semibold">{titulo}</p>
        {detalhe && <p className="truncate text-xs text-muted-foreground">{detalhe}</p>}
      </div>
      {children}
    </div>
  );
}
