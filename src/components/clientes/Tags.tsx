import { useMemo, useState, type ReactNode } from "react";
import { corDaTag } from "@/components/clientes/cor-da-tag";
import { Check, Plus, X } from "@/components/icones";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMudarTags, useTags, useTagsDoContato } from "@/hooks/queries/useTags";
import { useAcao } from "@/hooks/useAcao";
import { tagsApi, type Tag } from "@/lib/api/tags";
import { normalizarBusca } from "@/lib/formato";
import { cn } from "@/lib/utils";

export function PontoDaTag({ tag }: { tag: Tag }) {
  return <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: corDaTag(tag) }} />;
}

export function ChipDaTag({ tag, onTirar, className }: { tag: Tag; onTirar?: () => void; className?: string }) {
  return (
    <span title={tag.name} className={cn("inline-flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-2 text-xs text-foreground", onTirar && "pr-0.5", className)}>
      <PontoDaTag tag={tag} />
      <span className="truncate">{tag.name}</span>
      {onTirar && (
        <button type="button" onClick={onTirar} aria-label={`Tirar a tag ${tag.name}`}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          <X aria-hidden="true" className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

/** As tags de uma linha ou cartão: as primeiras por extenso, o resto num "+2". */
export function TagsEmLinha({ ids, ...resto }: { ids: string[] | undefined; maximo?: number; className?: string }) {
  return ids?.length ? <ComTags ids={ids} {...resto} /> : null;
}

function ComTags({ ids, maximo = 2, className }: { ids: string[]; maximo?: number; className?: string }) {
  const { data: todas = [] } = useTags();
  const dele = todas.filter((t) => ids.includes(t.id));
  if (dele.length === 0) return null;
  const resto = dele.slice(maximo);
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      {dele.slice(0, maximo).map((t) => <ChipDaTag key={t.id} tag={t} className="shrink" />)}
      {resto.length > 0 && <span title={resto.map((t) => t.name).join(", ")} className="shrink-0 text-xs text-muted-foreground">+{resto.length}</span>}
    </span>
  );
}

/** Escolher uma tag ou criar outra digitando o nome. Serve a ficha e a seleção da lista. */
export function EscolherTag({ marcadas = [], onEscolher, children }: {
  marcadas?: string[];
  onEscolher: (tag: Tag) => void;
  children: ReactNode;
}) {
  const { data: todas = [] } = useTags();
  const mudar = useMudarTags();
  const agir = useAcao();
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const nome = termo.trim().slice(0, 40);
  const achadas = useMemo(() => todas.filter((t) => normalizarBusca(t.name).includes(normalizarBusca(termo))), [todas, termo]);
  const jaExiste = todas.some((t) => normalizarBusca(t.name) === normalizarBusca(nome));

  const criar = () => agir(async () => {
    onEscolher(await mudar.mutateAsync((orgId) => tagsApi.criar(orgId, nome)) as Tag);
    setTermo("");
  }, { erro: "Não foi possível criar a tag" });

  return (
    <Popover open={aberto} onOpenChange={(o) => { setAberto(o); if (!o) setTermo(""); }}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput value={termo} onValueChange={setTermo} placeholder="Buscar ou criar tag" />
          <CommandList>
            {achadas.length === 0 && !nome && <p className="px-3 py-6 text-center text-sm text-muted-foreground">Digite o nome da primeira tag.</p>}
            <CommandGroup>
              {achadas.map((t) => (
                <CommandItem key={t.id} value={t.id} onSelect={() => onEscolher(t)} className="min-h-8 gap-2 max-md:min-h-11">
                  <PontoDaTag tag={t} />
                  <span className="min-w-0 flex-1 truncate">{t.name}</span>
                  {marcadas.includes(t.id) && <Check aria-label="Marcada" className="h-4 w-4 shrink-0 text-primary" />}
                </CommandItem>
              ))}
              {nome && !jaExiste && (
                <CommandItem value="criar-tag" disabled={mudar.isPending} onSelect={() => void criar()} className="min-h-8 gap-2 max-md:min-h-11">
                  <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 truncate">Criar “{nome}”</span>
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** As tags na ficha do contato. */
export function TagsDoContato({ contactId }: { contactId: string }) {
  const { data: todas = [] } = useTags();
  const { data: ids, isError } = useTagsDoContato(contactId);
  const mudar = useMudarTags();
  const agir = useAcao();
  if (!ids || isError) return null;
  const dele = todas.filter((t) => ids.includes(t.id));

  const alternar = (tag: Tag) => {
    const tem = ids.includes(tag.id);
    void agir(() => mudar.mutateAsync(() => (tem ? tagsApi.tirar : tagsApi.por)([contactId], tag.id)), { erro: "Não foi possível mudar as tags" });
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {dele.map((t) => <ChipDaTag key={t.id} tag={t} onTirar={() => alternar(t)} />)}
      <EscolherTag marcadas={ids} onEscolher={alternar}>
        <button type="button" className="inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:h-9">
          <Plus aria-hidden="true" className="h-3 w-3" />Tag
        </button>
      </EscolherTag>
    </div>
  );
}
