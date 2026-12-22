/** Uma linha de barra: nome e número em cima, a barra embaixo. Com várias séries, empilhada. */
export function BarRow({ rotulo, valores, max, formatar = (v: number) => String(v), apoio }: {
  rotulo: string;
  valores: { nome: string; valor: number; cor: string }[];
  /** O maior TOTAL de linha: é contra ele que toda barra é lida. */
  max: number;
  formatar?: (v: number) => string;
  /** Depois do número, em cinza: "leads", "34%". */
  apoio?: string;
}) {
  const total = valores.reduce((s, v) => s + v.valor, 0);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="truncate" title={rotulo}>{rotulo}</span>
        <span className="shrink-0 font-semibold tabular-nums">
          {formatar(total)}
          {apoio && <span className="font-normal text-muted-foreground"> {apoio}</span>}
        </span>
      </div>
      <div className="flex h-2 w-full gap-px overflow-hidden rounded-full bg-muted">
        {valores.filter((v) => v.valor > 0).map((v) => (
          <div key={v.nome} className="h-full" title={`${v.nome}: ${formatar(v.valor)}`}
            style={{ width: `${max > 0 ? (v.valor / max) * 100 : 0}%`, background: v.cor }} />
        ))}
      </div>
    </div>
  );
}
