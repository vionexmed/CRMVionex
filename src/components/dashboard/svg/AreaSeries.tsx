/**
 * Série temporal em SVG puro: uma linha por série, todas na MESMA escala.
 *
 * Não há segundo eixo, de propósito: com duas escalas, o cruzamento entre "reais investidos"
 * e "leads" parece dizer algo e não diz nada. Grandezas diferentes são gráficos diferentes.
 *
 * O desenho é esticado (`preserveAspectRatio="none"`), então o que não pode deformar (marcas,
 * rótulos, dica) é HTML por cima, em porcentagem. Cor vai em `style`: `var()` em atributo de
 * apresentação do SVG não é garantido.
 */
import { cn } from "@/lib/utils";
import { tetoDoEixo } from "./eixo";
import { useHoverTooltip } from "./useHoverTooltip";

export type Serie = { nome: string; cor: string; pontos: number[]; preencher?: boolean };

export function AreaSeries({
  rotulos, series, altura = 220, formatar = (v: number) => String(v), formatarEixo = formatar, titulo,
}: {
  rotulos: string[];
  series: Serie[];
  altura?: number;
  /** O valor na dica, por inteiro. */
  formatar?: (v: number) => string;
  /** O valor no eixo, onde "R$ 1,2 mil" cabe e "R$ 1.200" não precisa. */
  formatarEixo?: (v: number) => string;
  /** O que o gráfico mostra, para leitor de tela. */
  titulo?: string;
}) {
  const total = rotulos.length;
  const { hover, aoMover, aoSair } = useHoverTooltip(total);

  if (total < 2) {
    return <p className="flex min-h-32 items-center justify-center text-center text-sm text-muted-foreground">O gráfico aparece a partir do segundo dia do período.</p>;
  }

  const { teto, passo } = tetoDoEixo(Math.max(0, ...series.flatMap((s) => s.pontos)));
  const marcas = Array.from({ length: teto / passo + 1 }, (_, i) => teto - i * passo);
  const xDe = (i: number) => (i / (total - 1)) * 100;
  const yDe = (v: number) => 100 - (v / teto) * 100;
  const caminho = (pontos: number[]) => pontos.map((v, i) => `${i === 0 ? "M" : "L"}${xDe(i).toFixed(2)},${yDe(v).toFixed(2)}`).join(" ");
  // Rótulos ralos: com 30 dias, mostrar todos vira borrão.
  const passoRotulo = Math.max(1, Math.ceil(total / 7));
  const i = hover?.indice ?? null;

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.nome} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-[3px] w-3.5 rounded-full" style={{ background: s.cor }} />{s.nome}
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-3">
        <div className="shrink-0 text-right text-xs tabular-nums text-muted-foreground" aria-hidden="true">
          {/* A coluna do eixo tem a largura da maior marca; as marcas em si são posicionadas. */}
          <span className="invisible block h-0">{marcas.map((m) => formatarEixo(m)).reduce((a, b) => (b.length > a.length ? b : a))}</span>
          <div className="relative" style={{ height: altura }}>
            {marcas.map((m) => (
              <span key={m} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${yDe(m)}%` }}>{formatarEixo(m)}</span>
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: altura }} onMouseMove={aoMover} onMouseLeave={aoSair} onTouchMove={aoMover} onTouchEnd={aoSair}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible" role="img"
              aria-label={titulo ?? `Evolução de ${series.map((s) => s.nome).join(", ")}`}>
              {marcas.map((m) => (
                <line key={m} x1="0" x2="100" y1={yDe(m)} y2={yDe(m)} vectorEffect="non-scaling-stroke" style={{ stroke: "hsl(var(--border))", strokeWidth: 1 }} />
              ))}
              {series.map((s) => (
                <g key={s.nome}>
                  {s.preencher && <path d={`${caminho(s.pontos)} L100,100 L0,100 Z`} style={{ fill: s.cor, fillOpacity: 0.12 }} />}
                  <path d={caminho(s.pontos)} vectorEffect="non-scaling-stroke"
                    style={{ fill: "none", stroke: s.cor, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }} />
                </g>
              ))}
            </svg>

            {i !== null && (
              <>
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted-foreground" style={{ left: `${xDe(i)}%` }} />
                {series.map((s) => (
                  <span key={s.nome} aria-hidden="true" className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card"
                    style={{ left: `${xDe(i)}%`, top: `${yDe(s.pontos[i] ?? 0)}%`, background: s.cor }} />
                ))}
                {/* A dica é ESCURA nos dois temas: `bg-foreground` inverte com o tema. */}
                <div
                  className={cn("pointer-events-none absolute top-2 z-10 min-w-32 whitespace-nowrap rounded-md bg-foreground px-3 py-2 text-xs text-background shadow-md",
                    i > total * 0.6 ? "-translate-x-[calc(100%+12px)]" : "translate-x-3")}
                  style={{ left: `${xDe(i)}%` }}
                >
                  <p className="opacity-75">{rotulos[i]}</p>
                  {series.map((s) => (
                    <p key={s.nome} className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-2 w-2 rounded-full ring-1 ring-background" style={{ background: s.cor }} />{s.nome}
                      </span>
                      <span className="font-semibold tabular-nums">{formatar(s.pontos[i] ?? 0)}</span>
                    </p>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="relative mt-2 h-4 text-xs tabular-nums text-muted-foreground" aria-hidden="true">
            {rotulos.map((r, n) => {
              const ultimo = n === total - 1;
              if (!ultimo && (n % passoRotulo !== 0 || total - 1 - n < passoRotulo * 0.75)) return null;
              return (
                <span key={n} className={cn("absolute whitespace-nowrap", !ultimo && (n / passoRotulo) % 2 === 1 && "max-sm:hidden",
                  !ultimo && total - 1 - n < passoRotulo * 1.5 && "max-sm:hidden", n > 0 && (ultimo ? "-translate-x-full" : "-translate-x-1/2"))} style={{ left: `${xDe(n)}%` }}>{r}</span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
