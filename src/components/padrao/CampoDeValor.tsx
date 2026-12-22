import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatarValorDigitado as emTexto, lerNumero } from "@/lib/formato";

const SIMBOLO: Record<string, string> = { BRL: "R$", USD: "US$", EUR: "€" };

export interface CampoDeValorProps extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type"> {
  valor: number | null | undefined;
  /** `null` quando o campo está vazio ou o que foi digitado não é número. */
  onChange: (valor: number | null) => void;
  moeda?: string;
}

/**
 * Campo de dinheiro: aceita "1500", "1.500" ou "1.500,00" e mostra "1.500,00" ao sair.
 *
 * O texto é do campo enquanto se digita. Converter a cada tecla (`type="number"` com
 * `Number(...)`) apagava a vírgula no meio de "1,5" e não deixava limpar o zero.
 */
export const CampoDeValor = React.forwardRef<HTMLInputElement, CampoDeValorProps>(
  ({ valor, onChange, moeda = "BRL", className, onFocus, onBlur, ...props }, ref) => {
    const [texto, setTexto] = React.useState(() => emTexto(valor));
    const digitando = React.useRef(false);
    React.useEffect(() => { if (!digitando.current) setTexto(emTexto(valor)); }, [valor]);
    const simbolo = SIMBOLO[moeda] ?? moeda;
    return (
      <div className="relative w-full">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">{simbolo}</span>
        <Input
          ref={ref}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          {...props}
          className={cn("tabular-nums", simbolo.length > 2 ? "pl-11" : "pl-9", className)}
          value={texto}
          onFocus={(e) => { digitando.current = true; e.target.select(); onFocus?.(e); }}
          onChange={(e) => { setTexto(e.target.value); onChange(lerNumero(e.target.value)); }}
          onBlur={(e) => { digitando.current = false; setTexto(emTexto(lerNumero(e.target.value))); onBlur?.(e); }}
        />
      </div>
    );
  },
);
CampoDeValor.displayName = "CampoDeValor";
