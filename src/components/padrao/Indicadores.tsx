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
    "vx-respiro flex min-w-0 flex-col gap-1 rounded-lg bg-card text-left shadow-card max-sm:p-4",
    onClick && "cursor-pointer outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring",
    selecionado && "ring-2 ring-inset ring-primary",
    className,
  );
  const corpo = (
    <>
      <div className={cn("flex items-center gap-1.5 text-sm", selecionado ? "font-semibold text-foreground" : "text-muted-foreground")}>
        <span data-fiel className="vx-indicador-texto truncate">{rotulo}</span>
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
      {subtexto && <p className="vx-indicador-texto text-xs text-muted-foreground sm:truncate">{subtexto}</p>}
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
 * Os números do topo em cartões soltos, com o mesmo vão e o mesmo respiro do Início.
 *
 * Lado a lado só a partir de 1280px, porque "R$ 1.849.312" não cabe num cartão de 170px;
 * com cinco ou mais, a letra só chega ao tamanho cheio a partir de 1400px. Antes disso são
 * duas colunas, e o ímpar que sobra ocupa a linha.
 */
export function GradeDeIndicadores({ children, className }: { children: React.ReactNode; className?: string }) {
  const n = React.Children.toArray(children).length;
  return (
    <div
      className={cn(
        "vx-indicadores grid shrink-0 grid-cols-2 gap-4 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none",
        n >= 5 && "xl:max-[1399px]:[&_.tabular-nums]:text-xl",
        n % 2 === 1 && "max-xl:[&>*:last-child]:col-span-2",
        className,
      )}
    >
      {children}
    </div>
  );
}
