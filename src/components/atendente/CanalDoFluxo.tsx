import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

const CANAIS = [{ rotulo: "WhatsApp", para: "/atendimento/fluxo" }, { rotulo: "Instagram", para: "/atendimento/fluxo/instagram" }];

/** De qual canal é o fluxo na tela. São endereços diferentes, então são links. */
export function CanalDoFluxo({ className }: { className?: string }) {
  const { pathname } = useLocation();
  const noInstagram = pathname.startsWith(CANAIS[1].para);
  return (
    <nav aria-label="Canal do fluxo" className={cn("vx-segmento flex min-h-control shrink-0 gap-0.5 rounded-lg p-0.5", className)}>
      {CANAIS.map((c, i) => {
        const aqui = noInstagram === (i === 1);
        return (
          <Link key={c.para} to={c.para} aria-current={aqui ? "page" : undefined}
            className={cn("vx-control flex flex-1 items-center justify-center rounded-[10px] px-3 text-sm outline-none transition-colors duration-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              aqui ? "vx-segmento-ativo font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {c.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
