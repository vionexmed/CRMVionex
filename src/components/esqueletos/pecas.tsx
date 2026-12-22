/** As peças do desenho padrão, usado só na primeira visita a uma tela: a mesma marcação da página, com barras no lugar do texto. */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { contar, largura } from "./medidas";

export const Forma = ({ className, w, h }: { className?: string; w?: number | string; h?: number | string }) =>
  <span className={cn("block shrink-0 rounded-md vx-barra", className)} style={{ width: w, height: h }} />;

/** Um texto: ocupa a linha inteira do tamanho em volta, e pinta só a altura da letra. */
export const Traco = ({ w = "60%", className }: { w?: number | string; className?: string }) =>
  <span className={cn("inline-block h-[0.72em] max-w-full rounded-sm vx-barra align-baseline", className)} style={{ width: w }} />;

/** Nome em cima, apoio embaixo. */
export const Titulo = ({ i, k = 0 }: { i: number; k?: number }) => (
  <span className="block min-w-0 flex-1">
    <span className="block text-sm"><Traco w={largura(i, k)} /></span>
    <span className="block text-xs"><Traco w={largura(i + 2, k)} /></span>
  </span>
);

export const Moldura = ({ titulo, className, children }: { titulo?: string; className?: string; children?: ReactNode }) => (
  <section className={cn("vx-respiro flex min-w-0 flex-col rounded-lg bg-card shadow-card", className)}>
    {titulo && <header className="mb-4 flex min-h-8 items-center"><h2 className="vx-titulo-secao truncate">{titulo}</h2></header>}
    {children}
  </section>
);

export const Linhas = ({ linhas = 5, figura = "circulo", className, linha }: { linhas?: number; figura?: "circulo" | "quadrado" | "caixa" | null; className?: string; linha?: string }) => (
  <div className={cn("divide-y divide-border/60", className)}>
    {contar(linhas).map((i) => (
      <div key={i} className={cn("flex min-h-14 items-center gap-3 py-2", linha)}>
        {figura && <Forma className={figura === "circulo" ? "h-8 w-8 rounded-full" : figura === "quadrado" ? "h-8 w-8" : "h-4 w-4 rounded-full"} />}
        <Titulo i={i} />
        <span className="w-20 shrink-0 text-right text-sm"><Traco w={largura(i, 1)} /></span>
      </div>
    ))}
  </div>
);

export const Barra = ({ inicio = false, controles = 3 }: { inicio?: boolean; controles?: number }) => (
  <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
    {inicio && <Forma className="h-control w-28 max-md:h-11 max-sm:w-full" />}
    <Forma className="h-control min-w-0 flex-1 max-md:h-11 sm:w-72 sm:flex-none" />
    <span className="ml-auto flex items-center gap-4 pr-2 text-sm">{contar(controles).map((i) => <Traco key={i} w={72} className="max-sm:!w-5" />)}</span>
  </div>
);

export const Abas = ({ quantas = 5 }: { quantas?: number }) => (
  <div className="flex min-h-11 shrink-0 items-center gap-6 overflow-hidden text-sm sm:min-h-10">{contar(quantas).map((i) => <Forma key={i} className="h-2.5 rounded-sm" w={[72, 64, 96, 78, 70, 82, 92][i % 7]} />)}</div>
);

export const Indicadores = ({ quantos = 4 }: { quantos?: number }) => (
  <div className="grid grid-cols-2 gap-4 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
    {contar(quantos).map((i) => (
      <Moldura key={i} className="gap-1 max-sm:p-4">
        <span className="text-sm"><Traco w={largura(i)} /></span>
        <span className="text-2xl max-sm:text-xl"><Traco w={largura(i, 1)} /></span>
        <span className="text-xs"><Traco w={largura(i, 2)} /></span>
      </Moldura>
    ))}
  </div>
);

export function Tabela({ colunas, linhas = 12, figura = true, altura = "h-14" }: { colunas: string[]; linhas?: number; figura?: boolean; altura?: string }) {
  const grade = { gridTemplateColumns: `minmax(0,2.2fr) repeat(${colunas.length - 1}, minmax(0,1fr))` };
  return (
    <div className="min-h-0 overflow-hidden rounded-lg bg-card shadow-card">
      <div className="grid h-10 items-center gap-6 border-b border-border px-5 text-sm font-semibold text-muted-foreground max-md:!grid-cols-1" style={grade}>
        {colunas.map((c, k) => <span key={c} className={cn("truncate", k > 0 && "max-md:hidden")}>{c}</span>)}
      </div>
      {contar(linhas).map((i) => (
        <div key={i} className={cn("grid items-center gap-6 border-b border-border/60 px-5 last:border-0 max-md:!grid-cols-1", altura)} style={grade}>
          <span className="flex min-w-0 items-center gap-3">{figura && <Forma className="h-8 w-8" />}<Titulo i={i} /></span>
          {colunas.slice(1).map((c, k) => <span key={c} className="text-sm max-md:hidden"><Traco w={largura(i, k + 1)} /></span>)}
        </div>
      ))}
    </div>
  );
}

export const Grafico = ({ altura = 240 }: { altura?: number }) => (
  <div className="flex items-end gap-3 sm:gap-5" style={{ height: altura }}>
    {[38, 60, 66, 52, 68, 62, 70, 80, 72, 90, 76, 64].map((h, i) => <Forma key={i} className="flex-1 rounded-b-none" h={`${h}%`} />)}
  </div>
);
