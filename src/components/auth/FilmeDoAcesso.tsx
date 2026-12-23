import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "@/components/icones";
import filme from "@/assets/acesso.mp4";
import quadro from "@/assets/acesso.webp";

const vale = (consulta: string) => window.matchMedia(consulta).matches;
const poupando = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * O filme da entrada: as telas do CRM com a IA trabalhando, mudo e em laço, com dados inventados.
 *
 * Só é baixado onde aparece: no celular não há lateral, e quem pediu menos movimento ou economia de
 * dados fica com um quadro parado e o botão para ver.
 */
export function FilmeDoAcesso() {
  const video = useRef<HTMLVideoElement>(null);
  const [cabe] = useState(() => vale("(min-width: 1024px)"));
  const [tocando, setTocando] = useState(() => !vale("(prefers-reduced-motion: reduce)") && !poupando());

  useEffect(() => {
    // O navegador pode recusar (modo de pouca energia do Safari): fica o quadro, com o botão.
    if (tocando) void video.current?.play().catch(() => setTocando(false));
    else video.current?.pause();
  }, [tocando]);

  if (!cabe) return null;
  return (
    <>
      <video ref={video} src={filme} poster={quadro} muted loop playsInline preload={tocando ? "auto" : "none"} aria-hidden="true" tabIndex={-1}
        className="vx-filme-do-acesso pointer-events-none absolute inset-0 h-full w-full object-contain" />
      <button type="button" onClick={() => setTocando((t) => !t)} aria-label={tocando ? "Pausar o vídeo" : "Tocar o vídeo"}
        className="absolute bottom-5 right-5 flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {tocando ? <Pause filled aria-hidden="true" className="h-4 w-4" /> : <Play filled aria-hidden="true" className="h-4 w-4" />}
      </button>
    </>
  );
}
