import * as React from "react";
import { Search } from "@/components/icones";

import { cn } from "@/lib/utils";

/**
 * "1 resultado" / "N resultados". O texto original do padrão diz "1 resultados",
 * o que é erro de concordância; aqui singular só para exatamente 1.
 */
export function textoDeContagem(n: number): string {
  return n === 1 ? "1 resultado" : `${n} resultados`;
}

export interface BarraDeFerramentasProps {
  /** O que a lista mostra, antes da busca: o seletor de funil. No celular fica na linha de cima. */
  inicio?: React.ReactNode;
  busca?: {
    valor: string;
    onChange: (valor: string) => void;
    placeholder?: string;
    rotulo?: string;
  };
  /** Número de resultados; omita para esconder o contador. */
  contador?: number;
  /** Controles secundários, alinhados à direita. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * O que se digita aparece na hora, e a lista vem atrás (`startTransition`): redesenhar a tabela
 * inteira a cada tecla atrasava a letra seguinte.
 */
function CampoDaBusca({ valor, onChange, placeholder = "Pesquisar…", rotulo = "Pesquisar" }: NonNullable<BarraDeFerramentasProps["busca"]>) {
  const [texto, setTexto] = React.useState(valor);
  const [atualizando, seguir] = React.useTransition();
  // Com a lista em dia, valor diferente veio de fora: "Limpar filtros", voltar, um link.
  React.useEffect(() => { if (!atualizando) setTexto(valor); }, [valor, atualizando]);
  return (
    <input
      type="search"
      value={texto}
      onChange={(e) => { const v = e.target.value; setTexto(v); seguir(() => onChange(v)); }}
      placeholder={placeholder}
      aria-label={rotulo}
      className="vx-campo h-control w-full rounded-md bg-card pl-8 pr-2.5 text-sm text-foreground max-md:h-11 max-md:text-base placeholder:text-muted-foreground"
    />
  );
}

/**
 * Linha de ferramentas da lista: busca + contador à esquerda, controles à direita.
 *
 * No celular tudo cabe em UMA linha: a busca encolhe e os controles ficam só no ícone
 * (o `BotaoTracejado` esconde o texto). A contagem desce para baixo da busca.
 */
export function BarraDeFerramentas({ inicio, busca, contador, children, className }: BarraDeFerramentasProps) {
  return (
    <div data-fiel className={cn("flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2", className)}>
      {inicio && <div className="flex min-w-0 items-center max-sm:w-full">{inicio}</div>}
      {busca && (
        <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -mt-2 text-muted-foreground"
            aria-hidden="true"
          />
          <CampoDaBusca {...busca} />
        </div>
      )}
      {contador !== undefined && (
        <span className="text-sm tabular-nums text-muted-foreground max-sm:order-last max-sm:w-full" aria-live="polite">
          {textoDeContagem(contador)}
        </span>
      )}
      {children && <div className="ml-auto flex items-center gap-1">{children}</div>}
    </div>
  );
}
