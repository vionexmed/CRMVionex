import { useId, type ReactNode } from "react";
import { Check, type TipoIcone } from "@/components/icones";
import { cn } from "@/lib/utils";

/**
 * Pergunta que se responde com um toque: uma opção, ou várias com `varias`. São `radio` e
 * `checkbox` de verdade: o teclado e o leitor de tela tratam como a lista que é.
 * Com `icones`, cada opção vira um bloco com desenho, em `colunas`.
 */
export function Escolhas({ pergunta, ajuda, opcoes, valor, onChange, varias = false, erro, icones, colunas }: {
  pergunta: string;
  ajuda?: ReactNode;
  opcoes: readonly string[];
  valor: readonly string[];
  onChange: (v: string[]) => void;
  varias?: boolean;
  erro?: string | null;
  icones?: Record<string, TipoIcone>;
  /** Classes de grade. Sem elas, as opções correm em linha. */
  colunas?: string;
}) {
  const id = useId();
  const apoio = erro || ajuda;
  return (
    <fieldset className="min-w-0" aria-describedby={apoio ? `${id}-apoio` : undefined}>
      <legend className="text-base font-semibold">{pergunta}</legend>
      {apoio && <p id={`${id}-apoio`} className={cn("mt-0.5 text-sm", erro ? "text-destructive" : "text-muted-foreground")}>{apoio}</p>}
      <div className={cn("mt-3 gap-2.5", colunas ? cn("grid", colunas) : "flex flex-wrap")}>
        {opcoes.map((o) => {
          const marcada = valor.includes(o), Icone = icones?.[o];
          return (
            <label key={o} className={cn(
              "group relative flex min-h-12 cursor-pointer select-none items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-sm transition-[background-color,border-color,box-shadow] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
              colunas && !icones && "text-center",
              marcada ? "border-primary bg-accent font-semibold text-accent-foreground ring-1 ring-inset ring-primary" : "border-border hover:border-primary/50 hover:shadow-card",
            )}>
              <input type={varias ? "checkbox" : "radio"} name={id} checked={marcada} className="sr-only"
                onChange={() => onChange(!varias ? [o] : marcada ? valor.filter((v) => v !== o) : [...valor, o])} />
              {Icone && <Icone filled={marcada} className={cn("h-5 w-5 shrink-0 transition-colors", marcada ? "text-primary" : "text-muted-foreground group-hover:text-primary")} />}
              <span className="min-w-0 flex-1 leading-tight">{o}</span>
              {varias && <span aria-hidden="true" className={cn("flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded border transition-colors", marcada ? "border-primary bg-primary-fill text-primary-foreground" : "border-input")}>{marcada && <Check className="h-3.5 w-3.5" />}</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
