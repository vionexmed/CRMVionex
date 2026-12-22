import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

/** Copia e confirma no próprio botão. A área de transferência pode ser negada: aí avisa. */
export function BotaoCopiar({ texto, oQue }: { texto: string; oQue: string }) {
  const { toast } = useToast();
  const [copiado, setCopiado] = useState(false);
  const relogio = useRef<number>();
  useEffect(() => () => window.clearTimeout(relogio.current), []);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      window.clearTimeout(relogio.current);
      relogio.current = window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      toast({ title: "Não foi possível copiar", description: "Selecione o texto e copie pelo teclado.", variant: "destructive" });
    }
  };
  return (
    <Button type="button" variant="outline" size="icon" className="shrink-0 bg-card" onClick={() => void copiar()} aria-label={`${copiado ? "Copiado" : "Copiar"}: ${oQue}`}>
      {copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
    </Button>
  );
}

/** Endereço ou chave em uma linha, com o botão de copiar ao lado. */
export function LinhaParaCopiar({ texto, oQue }: { texto: string; oQue: string }) {
  return (
    <div className="flex items-center gap-2">
      <code className="flex min-h-control min-w-0 flex-1 items-center break-all rounded-md bg-secondary px-3 py-1.5 font-mono text-xs">{texto}</code>
      <BotaoCopiar texto={texto} oQue={oQue} />
    </div>
  );
}

/** O botão tem coluna própria: sobre o texto, cobria o fim das linhas no celular. */
export function BlocoDeCodigo({ codigo, oQue }: { codigo: string; oQue: string }) {
  return (
    <div className="flex items-start gap-2 rounded-md bg-secondary p-2">
      <pre tabIndex={0} aria-label={oQue} className="max-h-72 min-w-0 flex-1 overflow-auto rounded-sm p-2 font-mono text-xs leading-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{codigo}</pre>
      <BotaoCopiar texto={codigo} oQue={oQue} />
    </div>
  );
}
