import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "@/components/icones";
import filme from "@/assets/acesso.mp4";
import quadro from "@/assets/acesso.webp";

const vale = (consulta: string) => window.matchMedia(consulta).matches;
const poupando = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * O fundo da entrada: um filme mudo das telas do CRM com a IA trabalhando, em laço, com dados
 * inventados. O cartão de acesso cobre o meio, então a ação do filme fica nos lados.
 *
 * Só é baixado onde aparece: no celular o cartão cobre quase tudo, e quem pediu menos movimento ou
 * economia de dados fica com um quadro parado e o botão para ver.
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
        className="vx-filme-do-acesso pointer-events-none fixed inset-0 -z-10 h-full w-full object-cover" />
      <button type="button" onClick={() => setTocando((t) => !t)} aria-label={tocando ? "Pausar o vídeo do fundo" : "Tocar o vídeo do fundo"}
        className="absolute bottom-5 right-6 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
        {tocando ? <Pause aria-hidden="true" className="h-4 w-4" /> : <Play aria-hidden="true" className="h-4 w-4" />}
      </button>
    </>
  );
}
