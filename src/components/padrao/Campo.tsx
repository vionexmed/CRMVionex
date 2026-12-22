import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Rótulo, controle e ajuda, já ligados: tocar no rótulo leva ao campo e o leitor de tela diz o
 * nome e o erro dele. Em `Select`, que recebe o id no gatilho, os filhos são uma função.
 */
export function Campo({ rotulo, ajuda, erro, className, children }: {
  rotulo: string;
  ajuda?: React.ReactNode;
  erro?: string | null;
  className?: string;
  children: React.ReactElement | ((props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode);
}) {
  const id = React.useId();
  const apoio = erro || ajuda;
  const props = { id, "aria-describedby": apoio ? `${id}-apoio` : undefined, "aria-invalid": erro ? (true as const) : undefined };
  return (
    <div className={cn("min-w-0 space-y-1", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {typeof children === "function" ? children(props) : React.cloneElement(children, props)}
      {apoio && <p id={`${id}-apoio`} className={cn("text-xs", erro ? "text-destructive" : "text-muted-foreground")}>{apoio}</p>}
    </div>
  );
}
