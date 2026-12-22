import * as React from "react";
import { MoreHorizontal } from "@/components/icones";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { iniciais } from "@/components/layout/ListaV1";
import { cn } from "@/lib/utils";

export interface CelulaDeNomeProps {
  nome: string;
  /** Linha pequena de apoio; aceita nós (ex.: valor em verde). */
  apoio?: React.ReactNode;
  /** Terceira linha, para o celular: o que no computador tem coluna própria. */
  detalhe?: React.ReactNode;
  className?: string;
}

/** Avatar circular com as iniciais + nome em negrito (truncado) + apoio opcional. */
export function CelulaDeNome({ nome, apoio, detalhe, className }: CelulaDeNomeProps) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <span
        data-avatar
        aria-hidden="true"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-neutral"
      >
        {iniciais(nome)}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground" title={nome}>
          {nome}
        </p>
        {apoio && <p className="truncate text-xs text-muted-foreground">{apoio}</p>}
        {detalhe && <div className="mt-0.5 truncate text-xs text-foreground">{detalhe}</div>}
      </div>
    </div>
  );
}

/* ---------- Selo, métrica, pontuação ---------- */

const TONS_DO_TEXTO = {
  neutro: "text-foreground",
  positivo: "text-success",
  negativo: "text-destructive",
  alerta: "text-warning",
} as const;

export interface MetricaProps {
  rotulo: string;
  valor: React.ReactNode;
  tom?: keyof typeof TONS_DO_TEXTO;
  className?: string;
}

/** Rótulo pequeno em cima, valor embaixo. */
export function Metrica({ rotulo, valor, tom = "neutro", className }: MetricaProps) {
  return (
    <div className={cn("flex flex-col", className)}>
      <span className="text-xs text-muted-foreground">{rotulo}</span>
      <span className={cn("text-sm font-semibold tabular-nums", TONS_DO_TEXTO[tom])}>{valor}</span>
    </div>
  );
}

/** Pontuação de 0 a 100: o número e uma barra curta que se compara de relance na coluna. */
export function Pontuacao({ valor, className }: { valor: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, valor));
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className="w-6 text-right text-sm tabular-nums text-foreground">{valor}</span>
      <span aria-hidden="true" className="h-1 w-8 overflow-hidden rounded-full bg-muted">
        <span className={cn("block h-full rounded-full", pct >= 50 ? "bg-primary" : "bg-muted-foreground")} style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

/* ---------- Menu "…" ---------- */

export interface AcaoDeLinha {
  rotulo: string;
  onSelect: () => void;
  icone?: React.ReactNode;
  destrutiva?: boolean;
}

export interface MenuDeLinhaProps {
  acoes: AcaoDeLinha[];
  rotulo?: string;
  className?: string;
}

/** Botão "…" que abre as ações da linha; não propaga o clique para a linha. */
export function MenuDeLinha({ acoes, rotulo = "Mais ações", className }: MenuDeLinhaProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={rotulo}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-secondary hover:text-primary data-[state=open]:bg-secondary data-[state=open]:text-primary focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {acoes.map((a) => (
          <DropdownMenuItem
            key={a.rotulo}
            onSelect={a.onSelect}
            className={cn("gap-2", a.destrutiva && "text-destructive focus:text-destructive")}
          >
            {a.icone}
            {a.rotulo}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
