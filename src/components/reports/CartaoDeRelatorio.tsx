/**
 * O bloco do painel e dos relatórios: título, ações e o gráfico ou tabela dentro de um cartão.
 * Carregando e vazio são dele, para que todo bloco os diga do mesmo jeito. Tabela usa `rente` e `vx-table rounded-none border-0 shadow-none`: quem desenha a
 * moldura é o cartão. A classe vai escrita em cada tabela, e não numa constante, porque o teste
 * de moldura procura `vx-table` no arquivo que monta a `<Table>`.
 */
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function CartaoDeRelatorio({
  titulo, descricao, acoes, rente = false, carregando = false, vazio, className, children,
}: {
  titulo: ReactNode;
  descricao?: ReactNode;
  acoes?: ReactNode;
  /** Sem respiro: para tabela, que desenha a própria borda até a do cartão. */
  rente?: boolean;
  carregando?: boolean;
  /** O que dizer no lugar do corpo quando não há o que desenhar. */
  vazio?: string | false | null;
  className?: string;
  children?: ReactNode;
}) {
  const corpo = carregando ? <Skeleton className="h-40" /> : vazio ? <VazioDoBloco>{vazio}</VazioDoBloco> : null;
  return (
    <Card className={cn("min-w-0 overflow-hidden", rente && "vx-rente", className)}>
      <CardHeader data-fiel className={cn(rente && "pb-2")}>
        <div className={cn("flex flex-wrap justify-between gap-x-4 gap-y-2", descricao ? "items-start" : "items-center")}>
          <div className="min-w-0">
            <CardTitle>{titulo}</CardTitle>
            {descricao && <p className="text-xs text-muted-foreground">{descricao}</p>}
          </div>
          {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
        </div>
      </CardHeader>
      <CardContent className={cn(rente && !corpo && "p-0")}>{corpo ?? children}</CardContent>
    </Card>
  );
}

/** Estado vazio dentro de um bloco. */
export function VazioDoBloco({ children }: { children: ReactNode }) {
  return <p className="flex min-h-32 items-center justify-center text-center text-sm text-muted-foreground">{children}</p>;
}

/** Duas colunas, a principal com o dobro -- a mesma grade do painel. */
export function GradeDeRelatorio({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] print:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]", className)}>
      {children}
    </div>
  );
}
