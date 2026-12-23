/** A receita dos últimos doze meses contra a meta, e quanto falta neste período. */
import { useHoverIndex } from "@/components/dashboard/svg/useHoverTooltip";
import { tetoDoEixo } from "@/components/dashboard/svg/eixo";
import { formatarMoedaCurta, formatarMoedaInteira, formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { MesDeReceita } from "./vendas";

const ALTURA = 248;

/** Barras em HTML, com a linha da meta por cima. O mês corrente é o cheio; os outros, o tom suave. */
export function ReceitaPorMes({ meses, meta }: { meses: MesDeReceita[]; meta: number | null }) {
  const { indice, apontar, limpar } = useHoverIndex();
  const maior = Math.max(...meses.map((m) => m.total));
  // A meta só estica o eixo se couber: dez vezes maior que as vendas, achataria todas as barras.
  const cabeMeta = meta !== null && meta <= Math.max(maior, 1) * 3;
  const { teto, passo } = tetoDoEixo(Math.max(maior, cabeMeta ? meta * 1.05 : 0));
  const marcas = Array.from({ length: Math.round(teto / passo) + 1 }, (_, i) => teto - i * passo);
  const foco = indice === null ? null : meses[indice];
  return (
    <div className="flex gap-3">
      <div aria-hidden="true" className="relative shrink-0 text-right text-xs tabular-nums text-muted-foreground" style={{ height: ALTURA }}>
        <span className="invisible block h-0 whitespace-nowrap">{marcas.map((m) => formatarMoedaCurta(m)).reduce((a, b) => (b.length > a.length ? b : a))}</span>
        {marcas.map((m) => <span key={m} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${100 - (m / teto) * 100}%` }}>{formatarMoedaCurta(m)}</span>)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: ALTURA }}>
          {marcas.map((m) => <span key={m} aria-hidden="true" className="absolute inset-x-0 border-t border-border/70" style={{ top: `${100 - (m / teto) * 100}%` }} />)}
          <ul className="absolute inset-0 flex" onMouseLeave={limpar}>
            {meses.map((m, i) => (
              <li key={m.chave} tabIndex={0} aria-label={`${m.nome}: ${formatarMoedaInteira(m.total)}`} onMouseEnter={() => apontar(i)} onFocus={() => apontar(i)} onBlur={limpar}
                className="flex h-full flex-1 min-w-0 items-end justify-center rounded px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-2">
                {/* O fundo do cartão por baixo do tom suave: senão as linhas do eixo atravessam a barra. */}
                <span className="block w-full max-w-10 rounded-t bg-card" style={{ height: m.total > 0 ? `max(3px, ${(m.total / teto) * 100}%)` : 0 }}>
                  <span className={cn("block h-full rounded-t transition-colors", i === meses.length - 1 || indice === i ? "bg-primary-fill" : "bg-primary/25")} />
                </span>
              </li>
            ))}
          </ul>
          {cabeMeta && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-warning" style={{ top: `${100 - (meta / teto) * 100}%` }}>
              <span className="absolute bottom-1 left-0 rounded bg-card px-1 text-xs font-semibold text-warning">Meta {formatarMoedaCurta(meta)}</span>
            </span>
          )}
          {foco && (
            <div className={cn("pointer-events-none absolute top-1 z-10 whitespace-nowrap rounded-md bg-foreground px-3 py-2 text-xs text-background shadow-md", indice! > 6 ? "-translate-x-full" : "")}
              style={{ left: `${((indice! + (indice! > 6 ? 0 : 1)) / meses.length) * 100}%` }}>
              <p className="opacity-75">{foco.nome}</p>
              <p className="text-sm font-semibold tabular-nums">{formatarMoedaInteira(foco.total)}</p>
              <p className="opacity-75">{formatarNumero(foco.quantidade)} {pluralizar(foco.quantidade, "venda")}</p>
            </div>
          )}
        </div>
        <div aria-hidden="true" className="mt-2 flex text-xs text-muted-foreground">
          {meses.map((m, i) => <span key={m.chave} className={cn("flex-1 text-center", i === meses.length - 1 && "font-semibold text-foreground", i % 2 === 0 && "max-sm:invisible")}>{m.mes}</span>)}
        </div>
      </div>
    </div>
  );
}

/** Meia-lua do cumprido, com a previsão num tom suave por trás. */
export function Meta({ vendido, previsao, meta }: { vendido: number; previsao: number; meta: number | null }) {
  const parte = (v: number) => (meta ? Math.min(1, v / meta) : 0);
  const cumprido = meta ? Math.round((vendido / meta) * 100) : null;
  const arco = "M 12 100 A 88 88 0 0 1 188 100";
  const volta = Math.PI * 88;
  const traco = (v: number) => ({ strokeDasharray: `${parte(v) * volta} ${volta + 20}` });
  return (
    <div className="flex flex-1 flex-col justify-between gap-5">
      <div className="relative mx-auto w-full max-w-60">
        <svg viewBox="0 0 200 110" role="img" aria-label={meta ? `${cumprido}% da meta de ${formatarMoedaInteira(meta)}` : "Sem meta definida"} className="block w-full">
          <path d={arco} fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-pressionado" />
          {meta !== null && previsao > vendido && <path d={arco} fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-card" style={traco(previsao)} />}
          {meta !== null && previsao > vendido && <path d={arco} fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-primary/25" style={traco(previsao)} />}
          {meta !== null && vendido > 0 && <path d={arco} fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-primary-fill" style={traco(vendido)} />}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="vx-titulo-tela tabular-nums">{cumprido === null ? "Sem dados" : `${formatarNumero(cumprido)}%`}</p>
          <p className="text-xs text-muted-foreground">{meta ? `de ${formatarMoedaInteira(meta)}` : "sem meta"}</p>
        </div>
      </div>
      <dl className="divide-y divide-border/60 text-sm">
        <Linha rotulo="Vendido" valor={formatarMoedaInteira(vendido)} marca="bg-primary-fill" />
        <Linha rotulo="Previsão" valor={formatarMoedaInteira(previsao)} marca="bg-primary/25" />
        {meta !== null && <Linha rotulo={vendido >= meta ? "Acima da meta" : "Falta"} valor={formatarMoedaInteira(Math.abs(meta - vendido))} marca="bg-pressionado" />}
      </dl>
    </div>
  );
}

const Linha = ({ rotulo, valor, marca }: { rotulo: string; valor: string; marca: string }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <dt className="flex items-center gap-2 text-muted-foreground"><span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-sm", marca)} />{rotulo}</dt>
    <dd className="font-semibold tabular-nums">{valor}</dd>
  </div>
);
