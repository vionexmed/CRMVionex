import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "@/components/icones";
import { ErrorState } from "@/components/layout/EstadoDaLista";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { BotaoDeIcone, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import { formatarTempoRelativo, pluralizar } from "@/lib/formato";

/**
 * Só os eventos que alguém de fato dispara: os de criação saem de `lead-capture` e
 * `public-api`; os de negócio, da fila lida por `process-automation`; os de orçamento, da página do cliente.
 */
export const EVENTOS_DE_WEBHOOK = [
  { value: "deal.won", label: "Negócio ganho" },
  { value: "deal.lost", label: "Negócio perdido" },
  { value: "deal.stage_changed", label: "Negócio mudou de etapa" },
  { value: "quote.approved", label: "Orçamento aprovado pelo cliente" },
  { value: "quote.rejected", label: "Orçamento recusado pelo cliente" },
  { value: "quote.payment_reported", label: "Cliente avisou que pagou" },
  { value: "contact.created", label: "Contato criado pelo site ou API" },
  { value: "deal.created", label: "Negócio criado pelo site ou API" },
  { value: "activity.created", label: "Atividade criada pela API" },
];

type Aviso = { id: string; name: string; url: string; events: string[] | null; is_active: boolean | null; last_triggered_at: string | null; failure_count: number | null };
const VAZIO = { name: "", url: "", events: [] as string[], secret: "" };

function urlSegura(texto: string) {
  try { return new URL(texto.trim()).protocol === "https:"; } catch { return false; }
}

export function WebhooksTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const chave = ["webhooks", orgId] as const;
  const { data: avisos = [], isPending, isError, refetch } = useQuery({
    queryKey: chave,
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => (await supabase.from("webhooks").select("id, name, url, events, is_active, last_triggered_at, failure_count")
      .eq("org_id", orgId!).order("created_at", { ascending: false }).throwOnError()).data as Aviso[],
  });
  const [criando, setCriando] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState<Aviso | null>(null);
  const reler = () => cache.invalidateQueries({ queryKey: chave });

  const urlErrada = form.url.trim() !== "" && !urlSegura(form.url);
  const pronto = form.name.trim() !== "" && urlSegura(form.url) && form.events.length > 0;

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !pronto || salvando) return;
    setSalvando(true);
    const ok = await agir(() => gravar(supabase.from("webhooks").insert({
      org_id: orgId, name: form.name.trim(), url: form.url.trim(), events: form.events, secret: form.secret.trim() || null,
    })), { ok: "Webhook criado", erro: "Não foi possível criar o webhook" });
    setSalvando(false);
    if (!ok) return;
    setCriando(false);
    setForm(VAZIO);
    void reler();
  };

  const mudar = async (id: string, ativo: boolean) => {
    await agir(() => gravar(supabase.from("webhooks").update({ is_active: ativo }).eq("id", id)), { erro: "Não foi possível mudar o webhook" });
    void reler();
  };

  const excluir = async () => {
    if (!excluindo) return;
    await agir(() => gravar(supabase.from("webhooks").delete().eq("id", excluindo.id)), { ok: "Webhook excluído", erro: "Não foi possível excluir o webhook" });
    setExcluindo(null);
    void reler();
  };

  return (
    <>
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
          <div className="min-w-0 space-y-1">
            <CardTitle>Webhooks</CardTitle>
            <CardDescription>O CRM avisa outro sistema quando algo acontece aqui.</CardDescription>
          </div>
          <Button variant="outline" size="sm" className="shrink-0" onClick={() => setCriando(true)}><Plus aria-hidden="true" />Novo webhook</Button>
        </CardHeader>
        <CardContent>
          {isError ? <ErrorState titulo="Não foi possível carregar os webhooks" onTentarNovamente={() => void refetch()} />
            : isPending ? <Skeleton className="h-control w-full" />
            : avisos.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum webhook configurado.</p>
            : (
              <ul className="divide-y divide-border">
                {avisos.map((w) => {
                  const falhas = w.failure_count ?? 0;
                  return (
                    <li key={w.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                          {w.name}
                          {falhas > 0 && <SeloComPonto tom="perigo">{falhas} {pluralizar(falhas, "falha seguida", "falhas seguidas")}</SeloComPonto>}
                        </p>
                        <p className="truncate font-mono text-xs text-muted-foreground" title={w.url}>{w.url}</p>
                        <p className="text-xs text-muted-foreground">
                          {(w.events ?? []).map((e) => EVENTOS_DE_WEBHOOK.find((x) => x.value === e)?.label ?? e).join(", ")}
                          {w.last_triggered_at ? ` · último envio ${formatarTempoRelativo(w.last_triggered_at)}` : " · nenhum envio ainda"}
                        </p>
                      </div>
                      <Switch checked={!!w.is_active} onCheckedChange={(v) => void mudar(w.id, v)} aria-label={`Webhook ${w.name} ativo`} />
                      <BotaoDeIcone aria-label={`Excluir o webhook ${w.name}`} icone={<Trash2 aria-hidden="true" />} onClick={() => setExcluindo(w)} />
                    </li>
                  );
                })}
              </ul>
            )}
        </CardContent>
      </Card>

      <Dialog open={criando} onOpenChange={setCriando}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Novo webhook</DialogTitle>
            <DialogDescription>Cada acontecimento marcado vira um POST em JSON para o endereço.</DialogDescription>
          </DialogHeader>
          <form onSubmit={criar} className="space-y-4">
            <Campo rotulo="Nome"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex.: avisar o financeiro" /></Campo>
            <Campo rotulo="Endereço" erro={urlErrada ? "Use um endereço completo que comece com https://" : null}>
              <Input type="url" inputMode="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://" />
            </Campo>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Avisar quando</legend>
              <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {EVENTOS_DE_WEBHOOK.map((ev) => (
                  <label key={ev.value} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.events.includes(ev.value)}
                      onCheckedChange={(v) => setForm({ ...form, events: v ? [...form.events, ev.value] : form.events.filter((e) => e !== ev.value) })} />
                    {ev.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Campo rotulo="Segredo (opcional)" ajuda="Assina cada envio no cabeçalho X-CRM-Signature, para o outro lado confirmar que veio daqui.">
              <Input value={form.secret} onChange={(e) => setForm({ ...form, secret: e.target.value })} autoComplete="off" />
            </Campo>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCriando(false)}>Cancelar</Button>
              <Button type="submit" disabled={!pronto || salvando}>Criar webhook</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir o webhook “${excluindo?.name ?? ""}”?`} onConfirmar={excluir} onFechar={() => setExcluindo(null)}>
        O outro sistema deixa de ser avisado, e nada diz isso a ele. Não dá para desfazer.
      </ConfirmarExclusao>
    </>
  );
}
