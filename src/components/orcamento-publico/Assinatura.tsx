import { useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LARGURA = 600, ALTURA = 200;
/** Assinou com o nome digitado: o servidor aceita esta palavra no lugar dos traços. */
export const COM_O_NOME = "nome";

/**
 * A assinatura, desenhada com o dedo ou o mouse. Sai como traços "M12 30L14 33" num quadro de
 * 600×200, o único formato que o servidor aceita. Quem não consegue desenhar assina com o nome.
 */
export function CampoDeAssinatura({ valor, onChange, nome, erro }: { valor: string; onChange: (v: string) => void; nome: string; erro?: string | null }) {
  const quadro = useRef<SVGSVGElement>(null);
  const tracos = useRef("");
  const ultimo = useRef<[number, number] | null>(null);
  const [desenho, setDesenho] = useState("");
  const digitada = valor === COM_O_NOME;

  const ponto = (e: PointerEvent): [number, number] => {
    const r = quadro.current!.getBoundingClientRect();
    const dentro = (v: number, max: number) => Math.round(Math.min(max, Math.max(0, v)));
    return [dentro(((e.clientX - r.left) / r.width) * LARGURA, LARGURA), dentro(((e.clientY - r.top) / r.height) * ALTURA, ALTURA)];
  };
  const comecar = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = ponto(e);
    ultimo.current = [x, y];
    tracos.current += `M${x} ${y}L${x} ${y}`;
    setDesenho(tracos.current);
  };
  const riscar = (e: PointerEvent) => {
    if (!ultimo.current || tracos.current.length > 19_000) return;
    const [x, y] = ponto(e), [a, b] = ultimo.current;
    if (Math.hypot(x - a, y - b) < 3) return;
    ultimo.current = [x, y];
    tracos.current += `L${x} ${y}`;
    setDesenho(tracos.current);
  };
  const soltar = () => { if (ultimo.current) onChange(tracos.current); ultimo.current = null; };
  const limpar = () => { tracos.current = ""; setDesenho(""); onChange(""); };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span id="rotulo-da-assinatura" className="text-sm font-medium">Assinatura</span>
        <div className="flex">
          {!digitada && desenho && <Button type="button" variant="ghost" size="sm" onClick={limpar}>Limpar</Button>}
          <Button type="button" variant="ghost" size="sm" onClick={() => { limpar(); if (!digitada) onChange(COM_O_NOME); }}>{digitada ? "Desenhar" : "Usar meu nome"}</Button>
        </div>
      </div>
      <div className={cn("relative overflow-hidden rounded-lg border bg-surface-2", erro ? "border-destructive" : "border-input")}>
        {digitada
          ? <p className="flex aspect-[3/1] items-center justify-center px-4 text-center text-3xl italic [font-family:'Segoe_Script','Snell_Roundhand','Brush_Script_MT',cursive]">{nome.trim() || "Seu nome"}</p>
          : (
            <>
              <svg ref={quadro} viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-labelledby="rotulo-da-assinatura" className="block aspect-[3/1] w-full cursor-crosshair touch-none"
                onPointerDown={comecar} onPointerMove={riscar} onPointerUp={soltar} onPointerCancel={soltar}>
                <line x1="40" x2={LARGURA - 40} y1={ALTURA - 45} y2={ALTURA - 45} className="stroke-border" strokeWidth="2" />
                <Traco d={desenho} />
              </svg>
              {!desenho && <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">Assine aqui com o dedo</p>}
            </>
          )}
      </div>
      {erro && <p role="alert" className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}

const Traco = ({ d }: { d: string }) => <path d={d} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />;

/** A assinatura já dada, no comprovante e no CRM. */
export function AssinaturaFeita({ assinatura, nome, className }: { assinatura: string; nome: string; className?: string }) {
  if (assinatura === COM_O_NOME) return <p className={cn("text-2xl italic [font-family:'Segoe_Script','Snell_Roundhand','Brush_Script_MT',cursive]", className)}>{nome}</p>;
  return <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={`Assinatura de ${nome}`} className={cn("h-20 w-60 max-w-full", className)}><Traco d={assinatura} /></svg>;
}
