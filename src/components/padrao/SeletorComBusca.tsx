import * as React from "react";
import { Check, ChevronDown } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { normalizarBusca } from "@/lib/formato";

export interface OpcaoComBusca {
  valor: string;
  rotulo: string;
  /** À direita, em cinza. */
  detalhe?: string | null;
  /** Também casa com a busca, sem aparecer (o e-mail da pessoa, o domínio da empresa). */
  busca?: string | null;
}

export interface SeletorComBuscaProps {
  id?: string;
  opcoes: OpcaoComBusca[];
  valor: string;
  aoMudar: (valor: string) => void;
  /** Mostra a opção "Nenhum" no topo. O valor dela é `"none"`. */
  permitirNenhum?: boolean;
  rotuloNenhum?: string;
  placeholder?: string;
  textoDaBusca?: string;
  textoVazio?: string;
  disabled?: boolean;
  className?: string;
}

/** Desenhar milhares de itens trava a abertura; quem procura digita o nome. */
const MAXIMO_NA_TELA = 100;

/**
 * Escolha única numa lista que não cabe na tela: contatos, empresas.
 *
 * O filtro é daqui, e não do cmdk: acha sem acento ("clinica" → "Clínica") e só desenha
 * os primeiros {@link MAXIMO_NA_TELA} resultados.
 */
export function SeletorComBusca({
  id, opcoes, valor, aoMudar, permitirNenhum = false, rotuloNenhum = "Nenhum", placeholder = "Selecionar",
  textoDaBusca = "Buscar", textoVazio = "Nada encontrado.", disabled, className,
}: SeletorComBuscaProps) {
  const [aberto, setAberto] = React.useState(false);
  const [termo, setTermo] = React.useState("");
  const escolhida = React.useMemo(() => opcoes.find((o) => o.valor === valor) ?? null, [opcoes, valor]);
  const achadas = React.useMemo(() => {
    const t = normalizarBusca(termo);
    return t ? opcoes.filter((o) => normalizarBusca(`${o.rotulo} ${o.busca ?? ""}`).includes(t)) : opcoes;
  }, [opcoes, termo]);

  const abrir = (o: boolean) => { setAberto(o); if (!o) setTermo(""); };
  const escolher = (v: string) => { aoMudar(v); abrir(false); };

  return (
    <Popover open={aberto} onOpenChange={abrir}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          // Igual ao `SelectTrigger`: na mesma tela, os dois não podem parecer controles diferentes.
          className={cn("vx-campo flex w-full justify-between px-2.5 font-normal text-foreground shadow-none hover:bg-card active:bg-card", className)}
        >
          <span className={cn("truncate", !escolhida && valor !== "none" && "text-muted-foreground")}>
            {escolhida?.rotulo ?? (valor === "none" && permitirNenhum ? rotuloNenhum : placeholder)}
          </span>
          <ChevronDown aria-hidden="true" className="!h-3 !w-3 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={termo} onValueChange={setTermo} placeholder={textoDaBusca} />
          <CommandList>
            {achadas.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{textoVazio}</p>}
            <CommandGroup>
              {permitirNenhum && !termo && (
                <Item valor="none" ativa={valor === "none"} onEscolher={escolher}>{rotuloNenhum}</Item>
              )}
              {achadas.slice(0, MAXIMO_NA_TELA).map((o) => (
                <Item key={o.valor} valor={o.valor} ativa={o.valor === valor} detalhe={o.detalhe} onEscolher={escolher}>{o.rotulo}</Item>
              ))}
            </CommandGroup>
            {achadas.length > MAXIMO_NA_TELA && (
              <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
                Mostrando {MAXIMO_NA_TELA} de {achadas.length}. Digite para encontrar os outros.
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** O `value` do cmdk é a identidade do item: pelo valor, e não pelo nome, senão dois homônimos viram um só. */
function Item({ valor, ativa, detalhe, onEscolher, children }: {
  valor: string; ativa: boolean; detalhe?: string | null; onEscolher: (v: string) => void; children: React.ReactNode;
}) {
  return (
    <CommandItem value={valor} onSelect={() => onEscolher(valor)} className="min-h-8 max-md:min-h-11">
      <span className={cn("min-w-0 flex-1 truncate", ativa && "font-semibold")}>{children}</span>
      {detalhe && <span className="ml-2 shrink-0 text-xs text-muted-foreground">{detalhe}</span>}
      {ativa && <Check aria-hidden="true" className="ml-2 h-4 w-4 shrink-0 text-primary" />}
    </CommandItem>
  );
}
