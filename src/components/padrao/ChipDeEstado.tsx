
import { ChevronDown } from "@/components/icones";
import { cn } from "@/lib/utils";
import { MenuDeOpcoes, type Opcao } from "./MenuDeOpcoes";

export interface ChipDeEstadoProps {
  /** Parte escura, ex.: "Ordenação". */
  rotulo: string;
  /** Valor atual (casa com `opcoes[].valor`). */
  valor: string;
  opcoes: Opcao[];
  onChange: (valor: string) => void;
  className?: string;
}

/** Botão sutil: rótulo apagado + valor em destaque; abre o menu de opções. */
export function ChipDeEstado({ rotulo, valor, opcoes, onChange, className }: ChipDeEstadoProps) {
  const atual = opcoes.find((o) => o.valor === valor)?.rotulo ?? valor;
  return (
    <MenuDeOpcoes
      rotuloDaLista={rotulo}
      opcoes={opcoes}
      valor={valor}
      onChange={onChange}
      gatilho={
        <button
          type="button"
          aria-haspopup="listbox"
          className={cn(
            "inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-sm outline-none",
            "hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring",
            className,
          )}
        >
          <span className="text-muted-foreground">{rotulo}</span>
          <span className="font-semibold text-foreground">{atual}</span>
          <ChevronDown aria-hidden="true" className="-ml-0.5 h-3.5 w-3.5 text-muted-foreground" />
        </button>
      }
    />
  );
}
