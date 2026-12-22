import { TableCell } from "@/components/ui/table";
import { formatarNumero } from "@/lib/formato";
import { cn } from "@/lib/utils";

/** Número alinhado à direita; o zero fica em cinza, para o olho achar onde aconteceu algo. */
export function CelulaDeNumero({ valor, formatar = formatarNumero, forte = false, className }: {
  valor: number; formatar?: (v: number) => string; forte?: boolean; className?: string;
}) {
  return (
    <TableCell className={cn("whitespace-nowrap text-right", valor === 0 ? "text-muted-foreground" : forte && "font-semibold", className)}>
      {formatar(valor)}
    </TableCell>
  );
}
