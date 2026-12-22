import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Um registro na visão em cartões. O cartão inteiro É o botão: abre com clique, Enter
 * ou espaço. Por isso não cabe outro controle dentro dele.
 */
export function CartaoDeRegistro({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "vx-card flex min-w-0 flex-col gap-3 rounded-lg bg-card p-4 text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** A grade dos cartões: rola por dentro sem cortar a sombra nem desalinhar da barra acima. */
export function GradeDeRegistros({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div data-rolagem="cartoes" className={cn("-m-1 grid min-h-0 flex-1 auto-rows-min grid-cols-1 content-start gap-4 overflow-y-auto p-1 sm:grid-cols-2 md:grid-cols-3 min-[1400px]:grid-cols-4", className)}>
      {children}
    </div>
  );
}
