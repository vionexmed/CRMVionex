import { useEffect, useRef } from "react";
import * as Janela from "@radix-ui/react-dialog";
import { Minimize2 } from "@/components/icones";
import type { FalaAoVivo } from "@/components/ligacao/ao-vivo";
import { BotoesDaLigacao, SituacaoDaLigacao, type AcoesDaLigacao } from "@/components/ligacao/ControlesDaLigacao";
import { Orbe, type Vozes } from "@/components/ligacao/Orbe";
import type { EstadoDaChamada } from "@/components/ligacao/telefone";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A ligação em tela cheia: o círculo, a conversa escrita ao vivo e os botões. Esc minimiza, nunca desliga. */
export function TelaDaLigacao({ chamada, vozes, falas, aberta, onMinimizar, ...acoes }: {
  chamada: EstadoDaChamada; vozes: Vozes; falas: FalaAoVivo[]; aberta: boolean; onMinimizar: () => void;
} & AcoesDaLigacao) {
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [falas, aberta]);
  const conversando = falas.length > 0;
  return (
    <Janela.Root open={aberta} onOpenChange={(a) => { if (!a) onMinimizar(); }}>
      <Janela.Portal>
        <Janela.Content aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}
          className="vx-tela-da-ligacao fixed inset-0 z-[60] flex flex-col items-center bg-background px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4 outline-none">
          <div className="flex w-full justify-end">
            <Button variant="ghost" onClick={onMinimizar}><Minimize2 aria-hidden="true" />Minimizar</Button>
          </div>
          <div className={cn("flex w-full flex-col items-center justify-center gap-8", conversando ? "shrink-0 py-4" : "flex-1")}>
            <Orbe vozes={vozes} chamando={chamada.fase !== "falando"} className={conversando ? "h-32 w-32 md:h-40 md:w-40" : "h-52 w-52 md:h-64 md:w-64"} />
            <div className="flex max-w-full flex-col items-center gap-1 text-center">
              <Janela.Title className="vx-titulo-painel max-w-full break-words">{chamada.nome}</Janela.Title>
              <SituacaoDaLigacao chamada={chamada} className="text-sm" />
            </div>
          </div>
          {conversando && (
            <div className="vx-conversa-ao-vivo w-full max-w-2xl flex-1 overflow-y-auto" aria-label="Conversa ao vivo" role="log">
              <ol className="flex flex-col gap-2 px-1 pb-2 pt-8">
                {falas.map((f, i) => (
                  <li key={i} className={cn("max-w-[85%] rounded-lg px-3.5 py-2 text-base", f.quem === "equipe" ? "self-end bg-pastel-6 text-pastel-6-fg" : "self-start bg-pastel-7 text-pastel-7-fg")}>
                    <span className="sr-only">{f.quem === "equipe" ? "Você: " : `${chamada.nome}: `}</span>
                    {f.texto} {f.parcial && <span className="opacity-70">{f.parcial}</span>}
                  </li>
                ))}
              </ol>
              <div ref={fim} />
            </div>
          )}
          <div className="flex shrink-0 items-center gap-5 pt-6"><BotoesDaLigacao grande chamada={chamada} {...acoes} /></div>
        </Janela.Content>
      </Janela.Portal>
    </Janela.Root>
  );
}
