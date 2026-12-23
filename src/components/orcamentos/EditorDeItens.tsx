import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Package, Plus, Search, Trash2 } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao/Controles";
import { CampoDeValor } from "@/components/padrao/CampoDeValor";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProdutos } from "@/hooks/queries/useProdutos";
import { useToast } from "@/hooks/use-toast";
import { itemDeProduto, totalDoItem } from "@/lib/api/orcamentos";
import type { Produto } from "@/lib/api/produtos";
import { formatarMoeda, formatarNumero, lerNumero, normalizarBusca } from "@/lib/formato";
import type { TipoDeItem } from "@/lib/orcamento-calculo";
import { comUmaOpcaoMarcada, itemLivre, paraCalculo, paraEdicao, type ItemEmEdicao } from "@/lib/orcamento-itens";
import { cn } from "@/lib/utils";

const TIPOS: { valor: TipoDeItem; rotulo: string }[] = [
  { valor: "incluido", rotulo: "Incluído" }, { valor: "opcional", rotulo: "Opcional" }, { valor: "alternativa", rotulo: "Opção de escolha" },
];

const NOME_DA_MOEDA: Record<string, string> = { BRL: "real", USD: "dólar", EUR: "euro" };

/**
 * Os itens de um orçamento ou modelo: uma tabela no computador, cartões no celular.
 *
 * O catálogo é ATALHO, não amarra: escolher um produto copia nome, unidade e preço, e dali em
 * diante o item é do orçamento. Corrigir o catálogo depois não muda o que já foi ofertado.
 */
export function EditorDeItens({ itens, onChange, moeda, aoMudarMoeda }: {
  itens: ItemEmEdicao[];
  onChange: (itens: ItemEmEdicao[]) => void;
  moeda: string;
  /** O primeiro produto define a moeda. Sem isto, só entram produtos da moeda atual. */
  aoMudarMoeda?: (moeda: string) => void;
}) {
  const { toast } = useToast();
  const mudar = (chave: number, parte: Partial<ItemEmEdicao>) => onChange(itens.map((i) => (i.chave === chave ? { ...i, ...parte } : i)));
  const mudarTipo = (chave: number, tipo: TipoDeItem) => onChange(comUmaOpcaoMarcada(itens.map((i) => (i.chave === chave ? { ...i, tipo, escolhido: false } : i))));

  const acrescentar = (p: Produto) => {
    if (p.moeda !== moeda) {
      // Somar R$ com US$ daria um total sem unidade, na página que o cliente aprova.
      if (itens.length > 0 || !aoMudarMoeda) {
        toast({
          title: "Moeda diferente",
          description: `${p.nome} está em ${NOME_DA_MOEDA[p.moeda] ?? p.moeda} e os itens estão em ${NOME_DA_MOEDA[moeda] ?? moeda}.`,
          variant: "destructive",
        });
        return;
      }
      aoMudarMoeda(p.moeda);
    }
    onChange([...itens, paraEdicao(itemDeProduto(p))]);
  };

  return (
    <section aria-label="Itens" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="vx-titulo-secao">Itens</h3>
        <div className="flex gap-2">
          <Catalogo aoEscolher={acrescentar} />
          <Button type="button" variant="outline" size="sm" onClick={() => onChange([...itens, itemLivre()])}><Plus />Item livre</Button>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-input px-4 py-8 text-center text-sm text-muted-foreground">
          Escolha um produto do catálogo ou acrescente um item livre.
        </p>
      ) : (
        <div className="max-md:space-y-3 md:overflow-hidden md:rounded-lg md:border md:border-border">
          <div aria-hidden="true" className={cn(LINHA, "border-b border-border bg-surface-2 py-2 text-xs text-muted-foreground max-md:hidden")}>
            <span>Item</span><span>Qtd.</span><span>Unidade</span><span>Preço</span><span>Desconto</span><span className="text-right">Total</span><span />
          </div>
          {itens.map((item, i) => (
            <div key={item.chave} role="group" aria-label={`Item ${i + 1}`} className={cn(LINHA, "py-2 max-md:rounded-lg max-md:border max-md:border-border max-md:p-3 md:[&:not(:last-child)]:border-b md:[&:not(:last-child)]:border-border")}>
              <Celula rotulo="Item" className="max-md:col-span-2">
                <Input value={item.nome} placeholder="Nome do item" onChange={(e) => mudar(item.chave, { nome: e.target.value })} />
              </Celula>
              <Celula rotulo="Quantidade"><CampoDeQuantidade valor={item.quantidade} onChange={(quantidade) => mudar(item.chave, { quantidade })} /></Celula>
              <Celula rotulo="Unidade"><Input value={item.unidade} placeholder="un" onChange={(e) => mudar(item.chave, { unidade: e.target.value })} /></Celula>
              <Celula rotulo="Preço"><CampoDeValor moeda={moeda} valor={item.preco_unit} onChange={(preco_unit) => mudar(item.chave, { preco_unit })} /></Celula>
              <Celula rotulo="Desconto"><CampoDeValor moeda={moeda} valor={item.desconto} onChange={(desconto) => mudar(item.chave, { desconto })} /></Celula>
              <p className="self-center text-sm font-semibold tabular-nums md:text-right">
                <span className="mr-2 text-xs font-normal text-muted-foreground md:sr-only">Total</span>
                {formatarMoeda(totalDoItem(paraCalculo(item)), moeda)}
              </p>
              <BotaoDeIcone
                aria-label={`Remover ${item.nome || `item ${i + 1}`}`} icone={<Trash2 aria-hidden="true" />} className="justify-self-end"
                onClick={() => onChange(comUmaOpcaoMarcada(itens.filter((x) => x.chave !== item.chave)))}
              />
              <div className="col-span-full flex flex-wrap items-center gap-2 md:pr-10">
                <Input
                  aria-label={`Descrição de ${item.nome || `item ${i + 1}`}`} value={item.descricao ?? ""} placeholder="Descrição para o cliente (opcional)" maxLength={1000}
                  className="min-w-0 flex-1 max-md:basis-full" onChange={(e) => mudar(item.chave, { descricao: e.target.value })}
                />
                <Select value={item.tipo} onValueChange={(v) => mudarTipo(item.chave, v as TipoDeItem)}>
                  <SelectTrigger aria-label={`Como ${item.nome || `o item ${i + 1}`} entra no orçamento`} className="w-44 max-md:flex-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{TIPOS.map((t) => <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>)}</SelectContent>
                </Select>
                {item.tipo !== "incluido" && (
                  <label className="flex min-h-control items-center gap-2 text-sm">
                    <Checkbox
                      checked={item.escolhido} disabled={item.tipo === "alternativa" && item.escolhido}
                      onCheckedChange={(v) => (item.tipo === "alternativa" ? onChange(comUmaOpcaoMarcada(itens, item.chave)) : mudar(item.chave, { escolhido: v === true }))}
                    />
                    Já vem marcado
                  </label>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {itens.some((i) => i.tipo !== "incluido") && (
        <p className="text-xs text-muted-foreground">Opcional: o cliente inclui se quiser. Opção de escolha: ele fica com uma só. O total conta o que já vem marcado.</p>
      )}
    </section>
  );
}

/** A mesma grade no cabeçalho e nas linhas; no celular, duas colunas com rótulo em cada campo. */
const LINHA = "grid grid-cols-2 items-start gap-2 md:grid-cols-[minmax(0,1fr)_4.5rem_4.5rem_8.5rem_8rem_7rem_2rem] md:px-3";

function Celula({ rotulo, className, children }: { rotulo: string; className?: string; children: ReactNode }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1 block text-xs text-muted-foreground md:sr-only">{rotulo}</span>
      {children}
    </label>
  );
}

const emTexto = (v: number | null) => (v === null ? "" : formatarNumero(v));

/** Aceita "1,5" e "1.200". O texto é do campo enquanto se digita, como no {@link CampoDeValor}. */
function CampoDeQuantidade({ valor, onChange }: { valor: number | null; onChange: (v: number | null) => void }) {
  const [texto, setTexto] = useState(() => emTexto(valor));
  const digitando = useRef(false);
  useEffect(() => { if (!digitando.current) setTexto(emTexto(valor)); }, [valor]);
  return (
    <Input
      inputMode="decimal" autoComplete="off" className="tabular-nums" value={texto}
      onFocus={(e) => { digitando.current = true; e.target.select(); }}
      onChange={(e) => { setTexto(e.target.value); onChange(lerNumero(e.target.value)); }}
      onBlur={(e) => { digitando.current = false; setTexto(emTexto(lerNumero(e.target.value))); }}
    />
  );
}

/** Continua aberto depois de escolher: montar um orçamento é escolher vários produtos seguidos. */
function Catalogo({ aoEscolher }: { aoEscolher: (p: Produto) => void }) {
  const { data: produtos = [] } = useProdutos(true);
  const [termo, setTermo] = useState("");
  const achados = useMemo(() => {
    const t = normalizarBusca(termo);
    return (t ? produtos.filter((p) => normalizarBusca(`${p.nome} ${p.sku ?? ""}`).includes(t)) : produtos).slice(0, 100);
  }, [produtos, termo]);
  return (
    <Popover onOpenChange={(o) => { if (!o) setTermo(""); }}>
      <PopoverTrigger asChild><Button type="button" variant="outline" size="sm"><Search />Catálogo</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <Command shouldFilter={false}>
          <CommandInput value={termo} onValueChange={setTermo} placeholder="Buscar produto" />
          <CommandList>
            {achados.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {produtos.length === 0 ? "Nenhum produto ativo no catálogo." : "Nenhum produto encontrado."}
              </p>
            )}
            <CommandGroup>
              {achados.map((p) => (
                <CommandItem key={p.id} value={p.id} onSelect={() => aoEscolher(p)} className="gap-3">
                  {p.foto_url
                    ? <img src={p.foto_url} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded object-cover" />
                    : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-secondary text-muted-foreground"><Package aria-hidden="true" className="h-4 w-4" /></span>}
                  <span className="min-w-0 flex-1 truncate">{p.nome}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatarMoeda(Number(p.preco), p.moeda)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
