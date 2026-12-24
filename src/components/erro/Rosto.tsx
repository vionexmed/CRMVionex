import { cn } from "@/lib/utils";

/** O rosto de reserva, sem imagem nenhuma. `tom` é uma das três cores tiradas da cor da empresa. */
export function Rosto({ tom, className }: { tom: 1 | 2 | 3; className?: string }) {
  return (
    <span className={cn("vx-rosto", className)} data-tom={tom}>
      <span className="vx-olhos"><i /><i /></span>
      <span className="vx-boca" />
    </span>
  );
}
