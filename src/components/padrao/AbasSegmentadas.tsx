import * as React from "react";

import { cn } from "@/lib/utils";

export interface AbaSegmentada {
  valor: string;
  rotulo: string;
  icone?: React.ReactNode;
}

export interface AbasSegmentadasProps {
  abas: AbaSegmentada[];
  valor: string;
  onChange: (valor: string) => void;
  rotulo: string;
  className?: string;
}

/**
 * TabList do Fluent: a aba ativa tem semibold e o traço de marca embaixo.
 * Teclado (padrão WAI-ARIA de abas, ativação automática): setas movem e ativam,
 * Home/End vão às pontas, e só a aba ativa entra na ordem do Tab.
 */
export function AbasSegmentadas({ abas, valor, onChange, rotulo, className }: AbasSegmentadasProps) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);

  const ir = (i: number) => {
    const n = (i + abas.length) % abas.length;
    onChange(abas[n].valor);
    refs.current[n]?.focus();
  };

  const aoTeclar = (e: React.KeyboardEvent, i: number) => {
    if (e.key === "ArrowRight") ir(i + 1);
    else if (e.key === "ArrowLeft") ir(i - 1);
    else if (e.key === "Home") ir(0);
    else if (e.key === "End") ir(abas.length - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="tablist"
      aria-label={rotulo}
      className={cn("flex h-10 max-w-full shrink-0 gap-6 overflow-x-auto", className)}
    >
      {abas.map((a, i) => {
        const ativa = a.valor === valor;
        return (
          <button
            key={a.valor}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="tab"
            aria-selected={ativa}
            tabIndex={ativa ? 0 : -1}
            onClick={() => onChange(a.valor)}
            onKeyDown={(e) => aoTeclar(e, i)}
            className={cn(
              "vx-aba inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded px-0.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            )}
          >
            {a.icone}
            {a.rotulo}
          </button>
        );
      })}
    </div>
  );
}
