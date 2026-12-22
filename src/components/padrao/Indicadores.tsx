import * as React from "react";
import { Info } from "@/components/icones";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface CartaoDeIndicadorProps {
  rotulo: string;
  valor: React.ReactNode;
  subtexto?: React.ReactNode;
  selecionado?: boolean;
  /** Com onClick o cartão vira botão (filtra o painel por esse indicador). */
  onClick?: () => void;
  /** Texto do tooltip do ícone "i" ao lado do rótulo. */
  info?: string;
  /** Só para o que pede ação (prazo, atraso). Número bom não se pinta de verde. */
  tom?: "atencao" | "perigo";
  className?: string;
}

/** Um número do painel: rótulo, valor grande e o que o explica. Clicável, escolhe a métrica do gráfico. */
export function CartaoDeIndicador({
  rotulo,
  valor,
  subtexto,
  selecionado = false,
  onClick,
  info,
  tom,
  className,
}: CartaoDeIndicadorProps) {
  const classes = cn(
    "relative flex min-w-0 flex-col gap-1 bg-card px-4 py-3.5 text-left sm:px-5 sm:py-4",
    onClick && "cursor-pointer outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    selecionado && "after:absolute after:inset-x-4 sm:after:inset-x-5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary",
    className,
  );
  const corpo = (
    <>
      <div className={cn("flex items-center gap-1.5 text-sm", selecionado ? "font-semibold text-foreground" : "text-muted-foreground")}>
        <span className="truncate">{rotulo}</span>
        {info && (
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0} role="img" aria-label={info} className="flex text-muted-foreground">
                  <Info className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent>{info}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <div className={cn("truncate text-xl font-semibold tabular-nums sm:text-2xl", tom === "atencao" ? "text-warning" : tom === "perigo" ? "text-destructive" : "text-foreground")}>{valor}</div>
      {subtexto && <p className="text-xs text-muted-foreground sm:truncate">{subtexto}</p>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={selecionado} className={classes}>
      {corpo}
    </button>
  ) : (
    <div className={classes} data-selecionado={selecionado || undefined}>
      {corpo}
    </div>
  );
}

/**
 * Os números numa superfície só, separados por fios (o fundo da grade aparece no vão de
 * 1px). Cinco cartões soltos liam como cinco assuntos.
 *
 * Quantos couberem lado a lado: até quatro a partir de 1024px, cinco ou mais só a partir de
 * 1280px, porque "R$ 212.400" não cabe em 140px. Antes disso são duas colunas, e o ímpar que
 * sobra ocupa a linha.
 */
export function GradeDeIndicadores({ children, className }: { children: React.ReactNode; className?: string }) {
  const n = React.Children.toArray(children).length;
  return (
    <div
      className={cn(
        "vx-indicadores grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-lg bg-border shadow-card",
        n >= 5 ? "xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none" : "lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none",
        n % 2 === 1 && (n >= 5 ? "max-xl:[&>*:last-child]:col-span-2" : "max-lg:[&>*:last-child]:col-span-2"),
        className,
      )}
    >
      {children}
    </div>
  );
}
