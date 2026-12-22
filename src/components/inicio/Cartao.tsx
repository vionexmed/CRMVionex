import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** O cartão do Início: título, um caminho para a tela do assunto e o conteúdo. */
export function Cartao({ titulo, para, rotuloDoLink = "Ver tudo", acao, className, children }: {
  titulo: string; para?: string; rotuloDoLink?: string; acao?: ReactNode; className?: string; children: ReactNode;
}) {
  return (
    <section aria-label={titulo} className={cn("vx-respiro flex min-w-0 flex-col rounded-lg bg-card shadow-card", className)}>
      <header data-fiel className="mb-4 flex min-h-8 items-center justify-between gap-3">
        <h2 className="vx-titulo-secao truncate">{titulo}</h2>
        {acao ?? (para && <Link to={para} aria-label={`${rotuloDoLink}: ${titulo}`} className="shrink-0 rounded text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{rotuloDoLink}</Link>)}
      </header>
      {children}
    </section>
  );
}

/** A falha de um cartão é dita nele: um zero no lugar afirmaria o que a tela não sabe. */
export function FalhaNoCartao({ tentar }: { tentar: () => void }) {
  return (
    <p className="flex flex-1 flex-wrap items-center justify-center gap-x-2 py-8 text-sm text-muted-foreground">
      Não foi possível carregar.
      <button type="button" onClick={tentar} className="rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Tentar de novo</button>
    </p>
  );
}

export function VazioNoCartao({ titulo, children, acao }: { titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 py-8 text-center">
      <p className="text-sm font-semibold">{titulo}</p>
      {children && <p className="max-w-xs text-sm text-muted-foreground">{children}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  );
}

/** Antes da primeira venda: a silhueta do gráfico, para dar para ver o que ele vai mostrar, e o botão que o preenche. */
export function SilhuetaNoCartao({ forma, titulo, children, acao }: { forma: "colunas" | "linhas"; titulo: string; children: ReactNode; acao: ReactNode }) {
  const partes = forma === "colunas" ? [28, 40, 36, 52, 46, 60, 55, 70, 64, 80, 74, 92] : [100, 76, 58, 38, 24];
  return (
    <div className="relative flex min-h-60 flex-1 items-center justify-center">
      <div aria-hidden="true" className={cn("absolute inset-0 flex gap-3", forma === "linhas" && "flex-col justify-around", forma === "colunas" && "items-end sm:gap-5")}>
        {partes.map((p) => <span key={p} className={cn("bg-secondary", forma === "colunas" ? "flex-1 rounded-t" : "h-7 rounded")} style={forma === "colunas" ? { height: `${p}%` } : { width: `${p}%` }} />)}
      </div>
      <div className="relative m-4 max-w-xs rounded-lg bg-card px-6 py-5 text-center shadow-card">
        <p className="text-sm font-semibold">{titulo}</p>
        <p className="mt-1 text-sm text-muted-foreground">{children}</p>
        <div className="mt-3">{acao}</div>
      </div>
    </div>
  );
}

export const Carregando = ({ linhas = 4 }: { linhas?: number }) => (
  <div role="status" aria-label="Carregando" className="space-y-3">{Array.from({ length: linhas }, (_, i) => <Skeleton key={i} className="h-9" />)}</div>
);
