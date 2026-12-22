/** A coluna estreita do Início: como vai o mês e o que vem nos próximos dias. */
import { Link } from "react-router-dom";
import { useMetaMensal } from "@/components/negocios/meta-mensal";
import { quandoCurto } from "@/components/negocios/sinais";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarMoedaInteira, formatarNumero, pluralizar } from "@/lib/formato";
import { useAtividadesDoDia, useVendasDoMes } from "./useInicio";

const LINK = "rounded text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function VendasDoMes() {
  const { data, isPending, isError } = useVendasDoMes();
  const meta = useMetaMensal().data?.valor ?? null;
  const mes = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date());
  const cumprido = meta && data ? Math.round((data.ganhos.total / meta) * 100) : null;
  return (
    <section aria-label={`Vendas em ${mes}`} className="space-y-4">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="vx-titulo-secao">Vendas em {mes}</h2>
        <Link to="/reports" className={LINK}>Relatórios</Link>
      </header>
      {isPending ? <Skeleton className="h-28" /> : isError ? <p className="text-sm text-muted-foreground">Não foi possível carregar.</p> : (
        <>
          <div>
            <p className="vx-titulo-tela tabular-nums">{formatarMoedaInteira(data.ganhos.total)}</p>
            <p className="text-xs text-muted-foreground">
              {formatarNumero(data.ganhos.quantidade)} {pluralizar(data.ganhos.quantidade, "negócio ganho", "negócios ganhos")}
              {meta ? ` · ${cumprido}% da meta de ${formatarMoedaInteira(meta)}` : ""}
            </p>
            {cumprido !== null && (
              <div role="progressbar" aria-label="Meta do mês" aria-valuenow={Math.min(100, cumprido)} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary-fill" style={{ width: `${Math.min(100, cumprido)}%` }} />
              </div>
            )}
          </div>
          <Link to="/deals" className="flex items-baseline justify-between gap-2 border-t border-border pt-3 text-sm hover:underline">
            <span className="text-muted-foreground">Em aberto ({formatarNumero(data.abertos.quantidade)})</span>
            <span className="font-semibold tabular-nums">{formatarMoedaInteira(data.abertos.total)}</span>
          </Link>
        </>
      )}
    </section>
  );
}

export function ProximosDias({ dono }: { dono: string | null }) {
  const { data = [] } = useAtividadesDoDia("proximas", dono);
  if (data.length === 0) return null;
  return (
    <section aria-label="Próximos dias" className="space-y-2">
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="vx-titulo-secao">Próximos dias</h2>
        <Link to="/activities?ver=calendario" className={LINK}>Calendário</Link>
      </header>
      <ul className="divide-y divide-border/60">
        {data.map((a) => (
          <li key={a.id}>
            <Link to={`/activities?id=${a.id}`} className="flex items-baseline justify-between gap-3 rounded py-2 text-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="truncate">{a.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{quandoCurto(a.due_date!)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
