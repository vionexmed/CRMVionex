import * as React from "react";
import { CheckCircle2, Circle } from "@/components/icones";
import { cn } from "@/lib/utils";

/**
 * Uma escolha entre poucas opções que pedem explicação, uma por cartão. São `radio` de
 * verdade: setas trocam, Tab passa direto e o leitor de tela conta as opções.
 */
export function EscolhaEmCartoes<V extends string>({ rotulo, valor, onChange, opcoes, className }: {
  rotulo: string;
  valor: V;
  onChange: (v: V) => void;
  opcoes: readonly { valor: V; rotulo: string; descricao?: string }[];
  className?: string;
}) {
  const nome = React.useId();
  return (
    <fieldset className={cn("min-w-0 space-y-2", className)}>
      <legend className="sr-only">{rotulo}</legend>
      {opcoes.map((o) => {
        const marcada = o.valor === valor;
        return (
          <label
            key={o.valor}
            className={cn(
              "relative flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
              marcada ? "border-primary bg-accent" : "border-border hover:bg-surface-2",
            )}
          >
            <input type="radio" name={nome} value={o.valor} checked={marcada} onChange={() => onChange(o.valor)} className="sr-only" />
            {marcada
              ? <CheckCircle2 filled aria-hidden="true" className="h-5 w-5 shrink-0 text-primary" />
              : <Circle aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{o.rotulo}</span>
              {o.descricao && <span className="mt-0.5 block text-sm text-muted-foreground">{o.descricao}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
