import { useEffect, useState } from "react";
import { Dialpad, Mic, MicOff, PhoneOff } from "@/components/icones";
import { relogio, type EstadoDaChamada } from "@/components/ligacao/telefone";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const FASE = { preparando: "Preparando…", chamando: "Chamando…" };
const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const FOCO = "outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card";

export type AcoesDaLigacao = { onMudo: () => void; onTecla: (t: string) => void; onDesligar: () => void };

/** "Chamando…", o relógio e o aviso de gravação. */
export function SituacaoDaLigacao({ chamada: { fase, desde, gravando }, className }: { chamada: EstadoDaChamada; className?: string }) {
  return (
    <p className={cn("flex items-center gap-2 text-muted-foreground", className)}>
      <span role="status">{fase === "falando" ? <span className="sr-only">Em ligação</span> : FASE[fase]}</span>
      {fase === "falando" && <Tempo desde={desde!} />}
      {gravando && <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-destructive" />Gravando</span>}
    </p>
  );
}

/** Microfone, teclado e desligar. `grande` na tela da ligação, pequeno na barra. */
export function BotoesDaLigacao({ chamada: { fase, mudo }, grande, onMudo, onTecla, onDesligar }: { chamada: EstadoDaChamada; grande?: boolean } & AcoesDaLigacao) {
  const falando = fase === "falando";
  const botao = cn("flex shrink-0 items-center justify-center rounded-full disabled:text-desabilitado", FOCO, grande ? "h-14 w-14 bg-secondary hover:bg-pressionado" : "h-10 w-10 hover:bg-secondary max-md:h-11 max-md:w-11");
  const icone = grande ? "h-6 w-6" : "h-5 w-5";
  return (
    <>
      <button type="button" aria-label={mudo ? "Ligar o microfone" : "Desligar o microfone"} aria-pressed={mudo} disabled={!falando} onClick={onMudo}
        className={cn(botao, mudo && "bg-foreground text-background hover:bg-foreground/90")}>
        {mudo ? <MicOff aria-hidden="true" className={icone} /> : <Mic aria-hidden="true" className={icone} />}
      </button>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label="Teclado" disabled={!falando} className={botao}><Dialpad aria-hidden="true" className={icone} /></button>
        </PopoverTrigger>
        <PopoverContent side="top" className="vx-ligacao z-[70] grid w-44 grid-cols-3 gap-1 p-2">
          {TECLAS.map((t) => (
            <button key={t} type="button" onClick={() => onTecla(t)} className={cn("h-11 rounded-md text-base tabular-nums hover:bg-secondary", FOCO)}>{t}</button>
          ))}
        </PopoverContent>
      </Popover>
      <button type="button" aria-label="Desligar" onClick={onDesligar} className={cn(botao, "vx-desligar")}>
        <PhoneOff aria-hidden="true" className={icone} />
      </button>
    </>
  );
}

function Tempo({ desde }: { desde: number }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <span className="tabular-nums">{relogio((agora - desde) / 1000)}</span>;
}
