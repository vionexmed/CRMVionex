import { useEffect, useRef } from "react";
import type { TipoIcone } from "@/components/icones";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

export type AbaDePagina<T extends string> = {
  valor: T;
  rotulo: string;
  icone?: TipoIcone;
};

/** A rolagem fica na barra; todas as abas preservam nome e teclado do Radix. */
export function PageTabs<T extends string>({ abas, className }: { abas: AbaDePagina<T>[]; className?: string }) {
  const lista = useRef<HTMLDivElement>(null);
  // No celular as abas não cabem todas: a aberta tem de estar à vista. Só rola a barra;
  // `scrollIntoView` moveria também a página.
  useEffect(() => {
    const barra = lista.current;
    if (!barra) return;
    const mostrar = () => {
      const aberta = barra.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      if (aberta) barra.scrollLeft = aberta.offsetLeft - (barra.clientWidth - aberta.offsetWidth) / 2;
    };
    mostrar();
    const observador = new MutationObserver(mostrar);
    observador.observe(barra, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    return () => observador.disconnect();
  }, []);

  return (
    <TabsList data-fiel ref={lista} className={cn("relative flex h-auto w-full overflow-x-auto", className)}>
      {abas.map(({ valor, rotulo, icone: Icone }) => (
        <TabsTrigger key={valor} value={valor} aria-label={rotulo}>
          {Icone && <Icone aria-hidden="true" className="h-5 w-5 shrink-0" />}
          {rotulo}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
