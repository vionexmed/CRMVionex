import { Fragment, useMemo } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { lerTexto, type Pedaco } from "./agente";

const LINK = "rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const Linha = ({ pedacos }: { pedacos: Pedaco[] }) => (
  <>{pedacos.map((p, i) => p.tipo === "link" ? <Link key={i} to={p.para} className={LINK}>{p.texto}</Link>
    : p.tipo === "negrito" ? <strong key={i} className="font-semibold">{p.texto}</strong> : <Fragment key={i}>{p.texto}</Fragment>)}</>
);

/** A resposta do agente: texto, números em destaque e registros com link. Nunca vira HTML. */
export function TextoDoAgente({ texto, chegando = false }: { texto: string; chegando?: boolean }) {
  const blocos = useMemo(() => lerTexto(texto, chegando), [texto, chegando]);
  return (
    <div className="space-y-3 break-words text-sm leading-relaxed">
      {blocos.map((b, i) => {
        if (b.tipo === "paragrafo") return <p key={i}>{b.linhas.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Linha pedacos={l} /></Fragment>)}</p>;
        if (b.tipo === "lista") return <ul key={i} className="list-disc space-y-1 pl-5 marker:text-muted-foreground">{b.itens.map((l, j) => <li key={j}><Linha pedacos={l} /></li>)}</ul>;
        if (b.tipo === "numeros") return (
          <dl key={i} className="flex flex-wrap gap-2">
            {b.itens.map((n, j) => (
              <div key={j} className="min-w-0 flex-1 basis-[8.5rem] rounded-lg border border-border bg-card px-3 py-2.5">
                <dt className="truncate text-xs text-muted-foreground">{n.rotulo}</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums">{n.valor}</dd>
              </div>
            ))}
          </dl>
        );
        return (
          <ul key={i} className="divide-y divide-border rounded-lg border border-border bg-card">
            {b.itens.map((r, j) => (
              <li key={j} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2.5">
                <span className="min-w-0 flex-1 truncate"><Linha pedacos={r.nome} /></span>
                {r.detalhes.map((d, k) => <span key={k} className={cn("shrink-0 tabular-nums", k > 0 && "text-xs text-muted-foreground")}>{d}</span>)}
              </li>
            ))}
          </ul>
        );
      })}
    </div>
  );
}
