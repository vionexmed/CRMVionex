import { useEffect, useRef, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useLugarAoLado } from "@/components/crm/lado";
import { focarAJanela } from "@/components/crm/vizinhas";
import { Sheet, SheetAoLado, SheetContent } from "@/components/ui/sheet";
import { estaEscrevendo } from "@/components/atalhos/atalhos";
import type { Fechamento } from "@/hooks/useRascunho";
import { ocuparOLado } from "@/lib/ficha-aberta";
import { cn } from "@/lib/utils";

/**
 * A janela de uma ficha (contato, empresa, orçamento). Em tela larga ela se encaixa ao lado da
 * página, que continua viva: clicar em outra linha troca a ficha. Em tela menor, abre por cima.
 */
export function JanelaDaFicha({ aberta, registro, onFechar, fechamento, className, children }: {
  aberta: boolean;
  /** Quem está aberto. Ao passar para outro, a lista rola até a linha dele. */
  registro: string | undefined;
  onFechar: () => void;
  /** Da ficha que tem o que digitar. */
  fechamento?: Fechamento;
  className?: string;
  children: ReactNode;
}) {
  const lugar = useLugarAoLado(aberta);
  const encaixada = aberta && !!lugar;
  const fechar = (depois?: () => void) => (fechamento ? fechamento.fechar(depois) : (depois ?? onFechar)());
  const sair = useRef(fechar);
  sair.current = fechar;
  const estado = fechamento?.estado;

  useEffect(() => (encaixada ? ocuparOLado((depois) => sair.current(depois)) : undefined), [encaixada]);

  // Um link do menu ou da página trocaria de tela e levaria junto o que está escrito.
  useEffect(() => {
    if (!encaixada || !estado) return;
    const aoClicar = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!estado.current.sujo && !estado.current.ocupado) return;
      e.preventDefault();
      e.stopPropagation();
      sair.current(() => link.click());
    };
    document.addEventListener("click", aoClicar, true);
    return () => document.removeEventListener("click", aoClicar, true);
  }, [encaixada, estado]);

  useEffect(() => {
    if (encaixada && registro) document.querySelector(".vx-linha-aberta")?.scrollIntoView?.({ block: "nearest" });
  }, [encaixada, registro]);

  if (lugar) {
    return (
      <Sheet modal={false} open={aberta} onOpenChange={(o) => { if (!o) fechar(); }}>
        <SheetAoLado container={lugar} aria-describedby={undefined} onOpenAutoFocus={focarAJanela} className={className}
          // Esc num campo da página é do campo, e não da ficha ao lado.
          onEscapeKeyDown={(e) => { if (estaEscrevendo(e.target) && !lugar.contains(e.target as Node)) e.preventDefault(); }}>
          <ErrorBoundary naFicha chave={registro}>{children}</ErrorBoundary>
        </SheetAoLado>
      </Sheet>
    );
  }
  return (
    <Sheet open={aberta} onOpenChange={(o) => { if (!o) fechar(); }}>
      <SheetContent aria-describedby={undefined} onOpenAutoFocus={focarAJanela} className={cn("sm:max-w-[520px]", className)}><ErrorBoundary naFicha chave={registro}>{children}</ErrorBoundary></SheetContent>
    </Sheet>
  );
}
