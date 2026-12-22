import { useState } from "react";
import { cn } from "@/lib/utils";

const CICLO = 1600;

/** Todos pulsam na mesma fase, inclusive os que nascem no meio do ciclo: a troca de um esqueleto por outro não pisca. */
function Skeleton({ className, style, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const [atraso] = useState(() => `-${Math.round(performance.now() % CICLO)}ms`);
  return <div aria-hidden="true" className={cn("vx-esqueleto vx-pulsa rounded-md", className)} style={{ animationDelay: atraso, ...style }} {...props} />;
}

export { Skeleton };
