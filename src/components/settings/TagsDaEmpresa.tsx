import { useState, type FormEvent } from "react";
import { CORES_DE_TAG, corDaTag } from "@/components/clientes/cor-da-tag";
import { PontoDaTag } from "@/components/clientes/Tags";
import { Check, Pencil, Trash2 } from "@/components/icones";
import { BotaoDeIcone, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMudarTags, useTags } from "@/hooks/queries/useTags";
import { useAcao } from "@/hooks/useAcao";
import { tagsApi, type Tag } from "@/lib/api/tags";

/** Renomear, trocar a cor e excluir. Criar é na própria ficha, digitando o nome. */
export function TagsDaEmpresa() {
  const { data: tags = [] } = useTags();
  const mudar = useMudarTags();
  const agir = useAcao();
  const [editando, setEditando] = useState<Tag | null>(null);
  const [excluindo, setExcluindo] = useState<Tag | null>(null);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!editando?.name.trim()) return;
    const { id, name, color } = editando;
    if (await agir(() => mudar.mutateAsync(() => tagsApi.mudar(id, { name: name.trim(), color })), { ok: "Tag atualizada", erro: "Não foi possível salvar a tag" })) setEditando(null);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tags</CardTitle>
        <CardDescription>{tags.length ? "Marcam contatos e aparecem na lista e no Pipeline." : "Nenhuma ainda. Crie a primeira na ficha de um contato."}</CardDescription>
      </CardHeader>
      {tags.length > 0 && (
        <ul className="divide-y divide-border pb-1">
          {tags.map((t) => (
            <li key={t.id} className="flex min-h-11 items-center gap-2.5 px-[var(--respiro)]">
              <PontoDaTag tag={t} />
              <span className="min-w-0 flex-1 truncate text-sm">{t.name}</span>
              <BotaoDeIcone aria-label={`Editar a tag ${t.name}`} icone={<Pencil aria-hidden="true" />} onClick={() => setEditando(t)} />
              <BotaoDeIcone aria-label={`Excluir a tag ${t.name}`} icone={<Trash2 aria-hidden="true" />} onClick={() => setExcluindo(t)} />
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!editando} onOpenChange={(o) => { if (!o) setEditando(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Editar tag</DialogTitle>
            <DialogDescription>Muda em todos os contatos que têm esta tag.</DialogDescription>
          </DialogHeader>
          {editando && (
            <form onSubmit={salvar} className="space-y-4">
              <Campo rotulo="Nome"><Input value={editando.name} maxLength={40} onChange={(e) => setEditando({ ...editando, name: e.target.value })} /></Campo>
              <div role="group" aria-label="Cor" className="flex flex-wrap gap-2">
                {CORES_DE_TAG.map((c) => {
                  const cor = corDaTag({ name: "", color: c });
                  const ativa = corDaTag(editando) === cor;
                  return (
                    <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={ativa} onClick={() => setEditando({ ...editando, color: c })} style={{ background: cor }}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">
                      {ativa && <Check aria-hidden="true" className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditando(null)}>Cancelar</Button>
                <Button type="submit" disabled={mudar.isPending || !editando.name.trim()}>Salvar</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir a tag “${excluindo?.name ?? ""}”?`} onFechar={() => setExcluindo(null)}
        onConfirmar={async () => {
          await agir(() => mudar.mutateAsync(() => tagsApi.excluir(excluindo!.id)), { ok: "Tag excluída", erro: "Não foi possível excluir a tag" });
          setExcluindo(null);
        }}>
        Ela sai de todos os contatos. Os contatos continuam.
      </ConfirmarExclusao>
    </Card>
  );
}
