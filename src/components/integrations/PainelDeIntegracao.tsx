import { useCallback, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { SeloDeIntegracao, type EstadoIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { Contexto, useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";

/**
 * A configuração de uma integração, na mesma gaveta de 520px das fichas: "detalhe de uma coisa"
 * entra sempre por ali. Aqui mora só a moldura; o corpo é de cada cartão.
 */
export function PainelDeIntegracao({ chave, nome, icone: Icone, descricao, estado, aoAlternarAtivo, children, rodape }: {
  /** A mesma chave que `abrir()` recebe. */
  chave: string;
  nome: string;
  icone: ComponentType<{ className?: string }>;
  descricao: string;
  estado: EstadoIntegracao;
  /** Ausente: o topo mostra o estado em vez do interruptor. */
  aoAlternarAtivo?: (ligado: boolean) => void;
  children: ReactNode;
  rodape?: ReactNode;
}) {
  const { aberto, fechar } = useContextoDoPainel();
  return (
    <Sheet open={aberto === chave} onOpenChange={(o) => !o && fechar()}>
      <SheetContent className="flex flex-col gap-0 p-0 sm:max-w-[520px] sm:p-0">
        {/* `mr-8`: o `SheetContent` desenha o próprio X no canto. */}
        <header className="flex shrink-0 items-start gap-3 border-b border-border p-5">
          <Icone className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate">{nome}</SheetTitle>
            <SheetDescription className="mt-0.5">{descricao}</SheetDescription>
            {/* No celular o estado ao lado cortava o nome. */}
            {!aoAlternarAtivo && <span className="mt-1 flex sm:hidden"><SeloDeIntegracao estado={estado} /></span>}
          </div>
          {aoAlternarAtivo
            ? <Switch checked={estado === "ativo"} onCheckedChange={aoAlternarAtivo} aria-label={estado === "ativo" ? `Desativar ${nome}` : `Ativar ${nome}`} className="mr-8 mt-1 shrink-0" />
            : <span className="mr-8 mt-0.5 shrink-0 max-sm:w-0"><span className="max-sm:hidden"><SeloDeIntegracao estado={estado} /></span></span>}
        </header>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
        {rodape && <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-border p-4">{rodape}</footer>}
      </SheetContent>
    </Sheet>
  );
}

/** Mora aqui e não no arquivo do contexto, que é `.ts` puro por causa do `react-refresh`. */
export function ProvedorDoPainel({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState<string | null>(null);
  const abrir = useCallback((chave: string) => setAberto(chave), []);
  const fechar = useCallback(() => setAberto(null), []);
  const valor = useMemo(() => ({ aberto, abrir, fechar }), [aberto, abrir, fechar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
