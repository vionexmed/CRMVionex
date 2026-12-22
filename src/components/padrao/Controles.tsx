import * as React from "react";
import { ChevronDown } from "@/components/icones";

import { cn } from "@/lib/utils";
import { MenuDeOpcoes, type Opcao } from "./MenuDeOpcoes";

/**
 * Controle SECUNDÁRIO da barra de ferramentas: o botão sutil do Fluent (classe
 * `.vx-tracejado`, nome histórico), com 32px. O primário continua sendo o `Button`.
 *
 * Com ícone, o texto some no celular (continua no leitor de tela) e o botão vira um
 * quadrado de 44px: três botões com texto empurravam a busca para uma linha só dela.
 */
export interface BotaoTracejadoProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icone?: React.ReactNode;
}

export const BotaoTracejado = React.forwardRef<HTMLButtonElement, BotaoTracejadoProps>(
  ({ icone, className, children, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "vx-tracejado inline-flex h-control shrink-0 items-center gap-2 rounded-md px-2.5 text-sm font-normal max-md:h-11",
        icone && "max-sm:min-w-11 max-sm:justify-center max-sm:gap-1 max-sm:px-2",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:text-desabilitado",
        className,
      )}
      {...props}
    >
      {icone && <span className="flex shrink-0 items-center [&>svg]:h-4 [&>svg]:w-4 max-sm:[&>svg]:h-5 max-sm:[&>svg]:w-5">{icone}</span>}
      {typeof children === "string" && icone ? <span className="max-sm:sr-only">{children}</span> : children}
    </button>
  ),
);
BotaoTracejado.displayName = "BotaoTracejado";

export interface SeletorTracejadoProps {
  /** Texto do botão: fixo ("Visões") ou a escolha de agora ("Meus contatos"). */
  rotulo: string;
  /** Nome da lista para leitor de tela, quando o rótulo é a escolha. */
  rotuloDaLista?: string;
  icone?: React.ReactNode;
  opcoes: Opcao[];
  valor?: string;
  onChange?: (valor: string) => void;
  className?: string;
}

/**
 * Botão sutil com seta que abre uma lista de opções.
 * O rótulo não muda com a escolha (a opção marcada aparece no menu); quem quiser
 * mostrar o valor atual usa o ChipDeEstado.
 */
export function SeletorTracejado({ rotulo, rotuloDaLista, icone, opcoes, valor, onChange, className }: SeletorTracejadoProps) {
  return (
    <MenuDeOpcoes
      rotuloDaLista={rotuloDaLista ?? rotulo}
      opcoes={opcoes}
      valor={valor}
      onChange={onChange}
      alinhamento="end"
      gatilho={
        <BotaoTracejado icone={icone} className={cn("justify-between", className)} aria-haspopup="listbox" aria-label={rotuloDaLista ? `${rotuloDaLista}: ${rotulo}` : undefined}>
          <span className="flex-1 text-left max-sm:sr-only">{rotulo}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground max-sm:hidden" aria-hidden="true" />
        </BotaoTracejado>
      }
    />
  );
}

export interface BotaoDeIconeProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Obrigatório: o botão não tem texto visível. */
  "aria-label": string;
  icone: React.ReactNode;
}

/** Só ícone, 32px (44px no toque). Sutil como os vizinhos da barra: sem borda em repouso. */
export const BotaoDeIcone = React.forwardRef<HTMLButtonElement, BotaoDeIconeProps>(
  ({ icone, className, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "vx-tracejado inline-flex h-control w-[var(--control-h)] shrink-0 items-center justify-center rounded-md max-md:h-11 max-md:w-11",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:text-desabilitado [&>svg]:h-4 [&>svg]:w-4 max-md:[&>svg]:h-5 max-md:[&>svg]:w-5",
        className,
      )}
      {...props}
    >
      {icone}
    </button>
  ),
);
BotaoDeIcone.displayName = "BotaoDeIcone";
