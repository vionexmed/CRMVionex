import * as React from "react";
import { Loader2, Upload } from "@/components/icones";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/**
 * O lugar de escolher um arquivo: clicar ou soltar em cima. O nome do arquivo e o que fazer
 * com ele são de quem usa.
 */
export function EscolherArquivo({ aceita, dica, lendo = false, onArquivo, className }: {
  /** O `accept` do campo: ".xlsx,.csv". Vale também para o que é solto em cima. */
  aceita: string;
  dica: string;
  lendo?: boolean;
  onArquivo: (arquivo: File) => void;
  className?: string;
}) {
  const campo = React.useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = React.useState(false);

  const receber = (arquivo: File | undefined) => {
    if (!arquivo || lendo) return;
    // `accept` só filtra a janela do sistema: arquivo solto em cima passa por qualquer extensão.
    const tipos = aceita.split(",").map((t) => t.trim().toLowerCase());
    if (!tipos.some((t) => arquivo.name.toLowerCase().endsWith(t))) {
      toast({
        title: "Esse formato não é aceito",
        description: `${/\.xls$/i.test(arquivo.name) ? "É o formato antigo do Excel. Salve" : "Envie o arquivo"} como ${tipos.join(" ou ")}.`,
        variant: "destructive",
      });
      return;
    }
    onArquivo(arquivo);
  };

  return (
    <>
      <button
        type="button"
        disabled={lendo}
        onClick={() => campo.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); receber(e.dataTransfer.files[0]); }}
        className={cn(
          "flex min-h-40 w-full flex-col items-center justify-center gap-1 rounded-lg border border-input bg-surface-2 px-4 py-6 text-center transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          sobre && "border-primary bg-accent",
          className,
        )}
      >
        {lendo
          ? <Loader2 aria-hidden="true" className="mb-1 h-6 w-6 animate-spin text-muted-foreground" />
          : <Upload aria-hidden="true" className="mb-1 h-6 w-6 text-muted-foreground" />}
        <span className="text-sm font-semibold">{lendo ? "Lendo o arquivo…" : "Escolher arquivo ou soltar aqui"}</span>
        <span className="text-xs text-muted-foreground">{dica}</span>
      </button>
      <input
        ref={campo} type="file" accept={aceita} className="hidden" tabIndex={-1} aria-hidden="true"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          // Sem limpar, escolher o MESMO arquivo depois de um erro não dispara nada.
          e.target.value = "";
          receber(arquivo);
        }}
      />
    </>
  );
}
