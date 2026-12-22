import { BarRow } from "./BarRow";

/**
 * Barras horizontais empilhadas, com legenda: uma linha por pessoa, etapa ou situação.
 *
 * Horizontais porque o nome fica inteiro na linha dele. No gráfico vertical ele vira rótulo de
 * eixo, e com mais de quatro nomes começa a girar ou a cortar.
 */
export function BarrasAgrupadas<T>({ linhas, rotulo, series, formatar = (v: number) => String(v), vazio = "Sem dados" }: {
  linhas: T[];
  /** O nome da linha: a pessoa, a etapa, a situação. */
  rotulo: (item: T) => string;
  /** `cor` aceita função quando ela pertence à LINHA (ganho verde, perdido vermelho). */
  series: { nome: string; cor: string | ((item: T) => string); valor: (item: T) => number }[];
  formatar?: (v: number) => string;
  vazio?: string;
}) {
  const totalDe = (l: T) => series.reduce((s, x) => s + x.valor(l), 0);
  const comMovimento = linhas.filter((l) => totalDe(l) > 0);
  // Pelo TOTAL da linha: contra o maior valor avulso, a soma das partes passava de 100%, o
  // navegador espremia a barra e a comparação entre as pessoas saía errada.
  const max = Math.max(1, ...comMovimento.map(totalDe));

  if (comMovimento.length === 0) {
    return <p className="flex min-h-32 items-center justify-center text-center text-sm text-muted-foreground">{vazio}</p>;
  }

  return (
    <div className="space-y-3">
      {series.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {series.map((s) => (
            <li key={s.nome} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: typeof s.cor === "function" ? undefined : s.cor }} />
              {s.nome}
            </li>
          ))}
        </ul>
      )}
      {comMovimento.map((item, i) => (
        <BarRow
          key={i}
          rotulo={rotulo(item)}
          max={max}
          formatar={formatar}
          valores={series.map((s) => ({ nome: s.nome, valor: s.valor(item), cor: typeof s.cor === "function" ? s.cor(item) : s.cor }))}
        />
      ))}
    </div>
  );
}
