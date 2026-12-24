import type { ReactNode } from "react";
import { ArrowRight, Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";

/** Os botões do passo ficam no fim da coluna, sempre à vista, também no celular. */
export function Rodape({ aoVoltar, ocupado, children }: { aoVoltar?: () => void; ocupado?: boolean; children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-2 mt-auto bg-card px-2 pb-6 pt-4 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-10 before:bg-gradient-to-t before:from-card before:to-transparent sm:pb-8">
      <div className="flex items-center justify-between gap-3">
        {aoVoltar ? <Button type="button" variant="ghost" className="-ml-3.5 h-12 text-base" onClick={aoVoltar} disabled={ocupado}>Voltar</Button> : <span />}
        {children}
      </div>
    </div>
  );
}

/** O botão que leva adiante: grande, com a seta que anda ao passar o mouse. */
export function BotaoDeSeguir({ ocupado, desligado, rotulo, enquanto, onClick }: { ocupado: boolean; desligado?: boolean; rotulo: string; enquanto: string; onClick?: () => void }) {
  return (
    <Button type={onClick ? "button" : "submit"} className="group h-12 min-w-44 px-7 text-base" disabled={ocupado || desligado} onClick={onClick}>
      {ocupado ? enquanto : rotulo}
      {ocupado ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ArrowRight aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />}
    </Button>
  );
}
