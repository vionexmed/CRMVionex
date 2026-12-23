import { cloneElement, useState, type ComponentProps, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * O menu que se repete em toda linha de uma lista. Até o primeiro clique existe só o botão: cinquenta
 * linhas com dois menus montados cada uma eram a maior parte do tempo de abrir a tela.
 */
export function MenuAoClicar({ botao, children, align, isolar }: {
  botao: ReactElement;
  children: ReactNode;
  align?: ComponentProps<typeof DropdownMenuContent>["align"];
  /** Dentro de um cartão que se arrasta, os eventos do menu também não podem chegar a ele. */
  isolar?: Pick<ComponentProps<typeof DropdownMenuContent>, "onPointerDown" | "onKeyDown">;
}) {
  const [montado, setMontado] = useState(false);
  const semAbrirALinha = (e: MouseEvent) => e.stopPropagation();
  if (!montado) return cloneElement(botao, { "aria-haspopup": "menu", "aria-expanded": false, onClick: (e: MouseEvent) => { e.stopPropagation(); setMontado(true); } });
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger asChild>{cloneElement(botao, { onClick: semAbrirALinha })}</DropdownMenuTrigger>
      <DropdownMenuContent align={align} {...isolar} onClick={semAbrirALinha}>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
