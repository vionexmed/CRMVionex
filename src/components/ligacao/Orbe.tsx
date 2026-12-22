import { useEffect, useRef, type MutableRefObject } from "react";
import { cn } from "@/lib/utils";

/** Volume dos dois lados, de 0 a 1, vinte vezes por segundo. Em ref: em estado, a tela inteira renderizaria a cada um. */
export type Vozes = MutableRefObject<{ eu: number; outro: number }>;

/** O círculo que respira com a voz: azul quando a equipe fala, violeta quando é o cliente. */
export function Orbe({ vozes, chamando, className }: { vozes: Vozes; chamando: boolean; className?: string }) {
  const orbe = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let quadro = 0, nivel = 0, lado = 0;
    const passo = () => {
      const { eu, outro } = vozes.current;
      nivel += (Math.max(eu, outro) - nivel) * 0.16;
      // Sem ninguém falando, fica com a cor de quem falou por último.
      if (Math.max(eu, outro) > 0.12) lado += ((outro > eu ? 1 : 0) - lado) * 0.1;
      orbe.current?.style.setProperty("--voz", nivel.toFixed(3));
      orbe.current?.style.setProperty("--lado", lado.toFixed(3));
      quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [vozes]);
  return (
    <div ref={orbe} aria-hidden="true" data-chamando={chamando || undefined} className={cn("vx-orbe", className)}>
      <span className="vx-orbe-halo" />
      <span className="vx-orbe-corpo"><span className="vx-orbe-equipe" /><span className="vx-orbe-cliente" /><span className="vx-orbe-brilho" /></span>
    </div>
  );
}
