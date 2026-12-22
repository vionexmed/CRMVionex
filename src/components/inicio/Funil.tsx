/** O funil por etapa e os negócios que mais pesam nele. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Iniciais } from "@/components/layout/ListaV1";
import { dataCurta, diasNaEtapa } from "@/components/negocios/sinais";
import { AbasSegmentadas } from "@/components/padrao/AbasSegmentadas";
import { nomeDoContato } from "@/lib/contato-formato";
import { chaveDoDia, formatarMoedaInteira, formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { VazioNoCartao } from "./Cartao";
import { DIAS_PARADO } from "./useInicio";
import type { NegocioAberto } from "./useVendas";
import type { porEtapa } from "./vendas";

export function FunilPorEtapa({ etapas }: { etapas: ReturnType<typeof porEtapa> }) {
  const maior = Math.max(1, ...etapas.map((e) => e.total));
  return (
    <ol className="flex flex-1 flex-col justify-around gap-3">
      {etapas.map((e) => (
        <li key={e.id} className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="truncate" title={e.nome}>{e.nome}</span>
          <span className="h-7 overflow-hidden rounded bg-secondary">
            <span className="block h-full rounded bg-primary-fill" style={{ width: `${(e.total / maior) * 100}%` }} />
          </span>
          <span className="w-[6.5rem] text-right">
            <span className="block font-semibold tabular-nums">{formatarMoedaInteira(e.total)}</span>
            <span className="block text-xs text-muted-foreground">{formatarNumero(e.quantidade)} {pluralizar(e.quantidade, "negócio")}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

const QUAIS = [{ valor: "maiores", rotulo: "Maiores" }, { valor: "parados", rotulo: "Parados" }];

export function NegociosAbertos({ abertos, nomeDaEtapa, className }: { abertos: NegocioAberto[]; nomeDaEtapa: (id: string | null) => string; className?: string }) {
  const [quais, setQuais] = useState("maiores");
  const hoje = chaveDoDia(new Date());
  const parado = (d: NegocioAberto) => (diasNaEtapa(d) ?? 0) >= DIAS_PARADO;
  const lista = abertos.filter((d) => quais === "maiores" || parado(d)).sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0)).slice(0, 5);
  return (
    <section aria-label="Negócios em aberto" className={cn("vx-respiro flex min-w-0 flex-col rounded-lg bg-card shadow-card", className)}>
      <header className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-x-4">
        <h2 className="vx-titulo-secao">Negócios em aberto</h2>
        <AbasSegmentadas abas={QUAIS} valor={quais} onChange={setQuais} rotulo="Quais negócios" />
      </header>
      {lista.length === 0 ? (
        <VazioNoCartao titulo={quais === "parados" ? "Nenhum negócio parado" : "Nenhum negócio em aberto"}>
          {quais === "parados" ? `Todos avançaram de etapa nos últimos ${DIAS_PARADO} dias.` : "Os maiores do funil aparecem aqui."}
        </VazioNoCartao>
      ) : (
        <ul className="divide-y divide-border/60">
          {lista.map((d) => {
            const cliente = d.company?.name ?? (d.contact ? nomeDoContato(d.contact.first_name, d.contact.last_name) : null);
            const dias = diasNaEtapa(d) ?? 0;
            const vencida = !!d.close_date && d.close_date.slice(0, 10) < hoje;
            const [quando, alerta] = parado(d) ? [`Parado há ${dias} dias`, true] : vencida ? ["Previsão vencida", true] : d.close_date ? [`Fecha ${dataCurta(d.close_date)}`, false] : ["Sem previsão", false];
            return (
              <li key={d.id}>
                <Link to={`/deals/${d.id}`} className="-mx-2 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:grid-cols-[auto_minmax(0,1fr)_8rem_7rem]">
                  <Iniciais nome={cliente ?? d.title} forma={d.company ? "empresa" : "pessoa"} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{d.title}</span>
                    {cliente && <span className="block truncate text-xs text-muted-foreground">{cliente}</span>}
                  </span>
                  <span className="hidden truncate text-sm text-muted-foreground sm:block">{nomeDaEtapa(d.stage_id)}</span>
                  <span className="text-right">
                    <span className="block text-sm font-semibold tabular-nums">{formatarMoedaInteira(d.value, d.currency ?? undefined)}</span>
                    <span className={cn("block whitespace-nowrap text-xs", alerta ? "text-destructive" : "text-muted-foreground")}>{quando}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
