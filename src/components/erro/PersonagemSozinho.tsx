import { useEffect, useRef, useState } from "react";
import { olhar } from "./olhar";
import { Personagem } from "./Personagem";
import { SOZINHOS } from "./personagens";

/** Um só, para quando a falha é pequena: segue o cursor com os olhos e, ao toque, pula e chama outro da turma. */
export function PersonagemSozinho() {
  const caixa = useRef<HTMLSpanElement>(null);
  const [vez, setVez] = useState(() => Math.floor(Math.random() * SOZINHOS.length));
  useEffect(() => {
    const aoMover = (e: PointerEvent) => { if (caixa.current) olhar(caixa.current, e.clientX, e.clientY); };
    window.addEventListener("pointermove", aoMover, { passive: true });
    return () => window.removeEventListener("pointermove", aoMover);
  }, []);
  return (
    <span ref={caixa} aria-hidden="true" onPointerDown={() => setVez((v) => v + 1)} className="vx-sozinho">
      <span key={vez} className="vx-sozinho-pulo"><Personagem nome={SOZINHOS[vez % SOZINHOS.length]} className="h-24 w-auto" /></span>
    </span>
  );
}
