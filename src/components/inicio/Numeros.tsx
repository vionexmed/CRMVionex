/** Os quatro números do topo: vendido, em aberto, taxa de ganho e ticket médio. */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, type TipoIcone } from "@/components/icones";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarMoedaInteira, formatarNumero, formatarPercentual, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { ROTULO_DO_PERIODO, type Periodo, type resumirVendas } from "./vendas";

type Resumo = ReturnType<typeof resumirVendas>;

function Variacao({ v, unidade = "%" }: { v: number | null; unidade?: string }) {
  if (v === null || v === 0) return null;
  const Icone: TipoIcone = v > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", v > 0 ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive")}>
      <Icone aria-hidden="true" className="h-3 w-3" />{v > 0 ? "+" : "−"}{Math.abs(v) > 999 ? "999+" : formatarNumero(Math.abs(v))}{unidade}
    </span>
  );
}

function Numero({ rotulo, valor, variacao, apoio, para }: { rotulo: string; valor: string; variacao?: ReactNode; apoio: string; para: string }) {
  return (
    <Link to={para} className="vx-respiro flex min-w-0 flex-col rounded-lg bg-card shadow-card transition-shadow hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:p-4">
      <span data-fiel className="truncate text-sm text-muted-foreground">{rotulo}</span>
      <span className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="truncate text-2xl font-semibold tabular-nums max-sm:text-xl">{valor}</span>
        {variacao}
      </span>
      <span className="mt-1 truncate text-xs text-muted-foreground">{apoio}</span>
    </Link>
  );
}

export function Numeros({ resumo, periodo }: { resumo: Resumo | null; periodo: Periodo }) {
  if (!resumo) return <div role="status" aria-label="Carregando" className="contents">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-lg" />)}</div>;
  const { atual, aberto, variacao, limites } = resumo;
  const contra = `vs. ${limites.rotuloAntes}`;
  return (
    <>
      <Numero rotulo={`Vendido ${ROTULO_DO_PERIODO[periodo].replace("Este", "neste").toLowerCase()}`} valor={formatarMoedaInteira(atual.total)} variacao={<Variacao v={variacao.vendido} />}
        apoio={`${formatarNumero(atual.quantidade)} ${pluralizar(atual.quantidade, "venda")}${variacao.vendido === null ? "" : `, ${contra}`}`} para="/reports?aba=sales" />
      <Numero rotulo="Em aberto" valor={formatarMoedaInteira(aberto.total)} apoio={`${formatarNumero(aberto.quantidade)} ${pluralizar(aberto.quantidade, "negócio")} no funil`} para="/deals" />
      <Numero rotulo="Taxa de ganho" valor={atual.taxa === null ? "Sem dados" : formatarPercentual(atual.taxa, 0)} variacao={<Variacao v={variacao.taxa} unidade=" p.p." />}
        apoio={atual.encerrados ? `${formatarNumero(atual.quantidade)} de ${formatarNumero(atual.encerrados)} ${pluralizar(atual.encerrados, "encerrado")}` : "Nenhum negócio encerrado"} para="/reports?aba=sales" />
      <Numero rotulo="Ticket médio" valor={atual.ticket === null ? "Sem dados" : formatarMoedaInteira(atual.ticket)} variacao={<Variacao v={variacao.ticket} />}
        apoio={atual.ticket === null ? "Nenhuma venda no período" : variacao.ticket === null ? "por venda" : contra} para="/reports?aba=sales" />
    </>
  );
}
