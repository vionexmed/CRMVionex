import { useLigar } from "@/components/ligacao/telefone";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2, UserPlus } from "@/components/icones";
import { EstagioSelo } from "@/components/clientes/CelulasDeCliente";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useCadastrarDaConversa } from "@/hooks/queries/useAtendimento";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { ROTULO_CANAL } from "@/lib/api/atendimento";
import { formatarEmail, formatarTelefone } from "@/lib/contato-formato";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarDataHoraCurta, formatarMoeda } from "@/lib/formato";
import { Avatar, ICONE_CANAL } from "./ListaDeConversas";
import { rotuloDaConversa, type Conversa } from "./conversas";
import { Responsavel } from "./Responsavel";

/** O que ajuda a responder sem sair da conversa: quem é, o que está negociando e o que está marcado. */
function useFichaDoContato(contactId: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["contacts", orgId ?? "", "ficha-do-atendimento", contactId],
    enabled: !!orgId && !!contactId,
    queryFn: async () => {
      const [contato, negocios, atividades] = await Promise.all([
        supabase.from("contacts").select("id, title, email, phone, lifecycle_stage, company:companies(name)")
          .eq("org_id", orgId!).eq("id", contactId!).maybeSingle().throwOnError(),
        supabase.from("deals").select("id, title, value, currency, stage:pipeline_stages(name)")
          .eq("org_id", orgId!).eq("contact_id", contactId!).eq("status", "open").order("created_at", { ascending: false }).limit(5).throwOnError(),
        supabase.from("activities").select("id, title, due_date")
          .eq("org_id", orgId!).eq("contact_id", contactId!).is("completed_at", null).not("due_date", "is", null)
          .order("due_date", { ascending: true }).limit(3).throwOnError(),
      ]);
      return { contato: contato.data, negocios: negocios.data ?? [], atividades: atividades.data ?? [] };
    },
  });
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs text-muted-foreground">{rotulo}</dt><dd className="break-words text-sm">{children}</dd></div>;
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section className="border-t border-border px-5 py-4"><h3 className="mb-2.5 vx-titulo-item">{titulo}</h3>{children}</section>;
}

export function PainelDoContato({ conversa, outrosCanais, onAbrirConversa, onCadastrar }: {
  conversa: Conversa;
  outrosCanais: Conversa[];
  onAbrirConversa: (c: Conversa) => void;
  onCadastrar: () => void;
}) {
  const nome = rotuloDaConversa(conversa);
  const { pathname, search } = useLocation();
  const voltar = pathname + search;
  const { data, isLoading, isError, refetch } = useFichaDoContato(conversa.contact_id);
  const c = data?.contato;
  const Icone = ICONE_CANAL[conversa.canal];
  const ligar = useLigar();

  return (
    <aside aria-label={`Sobre ${nome}`} className="relative flex h-full min-h-0 flex-col overflow-y-auto bg-card">
      <div className="flex flex-col items-center px-5 pb-5 pt-6 text-center">
        <Avatar conversa={conversa} tamanho="lg" destaque />
        <p className="mt-2.5 max-w-full truncate text-base font-semibold">{nome}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground"><Icone aria-hidden="true" className="h-3.5 w-3.5" />{ROTULO_CANAL[conversa.canal]}</p>
        {conversa.contact_id
          ? <Button variant="outline" size="sm" asChild className="mt-4 w-full"><Link to={`/contacts?id=${conversa.contact_id}`}>Abrir ficha completa</Link></Button>
          : conversa.canal !== "instagram" && <Button size="sm" onClick={onCadastrar} className="mt-4 w-full"><UserPlus aria-hidden="true" />Cadastrar contato</Button>}
      </div>

      {!conversa.contact_id ? (
        <p className="border-t border-border px-5 py-4 text-sm text-muted-foreground">
          {conversa.canal === "instagram"
            ? "Esta conversa ainda não está ligada a um contato."
            : "Quem escreveu ainda não está na sua base. Ao cadastrar, estas mensagens passam a fazer parte do histórico do contato."}
        </p>
      ) : isLoading ? (
        <div role="status" aria-label="Carregando dados do contato" className="space-y-3 border-t border-border px-5 py-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div>
      ) : isError ? (
        <div role="alert" className="border-t border-border px-5 py-4 text-sm">
          <p>Não foi possível carregar os dados do contato.</p>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => void refetch()}>Tentar novamente</Button>
        </div>
      ) : <>
        <Bloco titulo="Dados">
          <dl className="space-y-3">
            {c?.lifecycle_stage && <Dado rotulo="Estágio"><EstagioSelo stage={c.lifecycle_stage} /></Dado>}
            {c?.company?.name && <Dado rotulo="Empresa">{c.company.name}</Dado>}
            {c?.title && <Dado rotulo="Cargo ou área">{c.title}</Dado>}
            {c?.phone && <Dado rotulo="Telefone"><a onClick={(e) => { if (ligar) { e.preventDefault(); ligar({ contato: c.id, nome }); } }} href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{formatarTelefone(c.phone)}</a></Dado>}
            {c?.email && <Dado rotulo="E-mail">{formatarEmail(c.email)}</Dado>}
            <Dado rotulo="Responsável">
              <Responsavel contactId={conversa.contact_id} ownerId={conversa.contato?.owner_id ?? null} className={conversa.contato?.owner_id ? "-ml-2" : "mt-1"} />
            </Dado>
          </dl>
        </Bloco>
        <Bloco titulo="Negócios em aberto">
          {data?.negocios.length ? (
            <ul className="-mx-2 space-y-0.5">
              {data.negocios.map((d) => (
                <li key={d.id}><Link to={`/deals/${d.id}`} state={{ voltar }} className="block rounded-md px-2 py-1.5 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="block truncate text-sm font-semibold">{d.title}</span>
                  <span className="block truncate text-xs tabular-nums text-muted-foreground">{formatarMoeda(d.value, d.currency ?? "BRL")}{d.stage?.name ? ` · ${d.stage.name}` : ""}</span>
                </Link></li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nenhum negócio em aberto.</p>}
        </Bloco>
        {!!data?.atividades.length && (
          <Bloco titulo="Próximas atividades">
            <ul className="space-y-2.5">
              {data.atividades.map((a) => {
                const atrasada = !!a.due_date && new Date(a.due_date) < new Date();
                return <li key={a.id}><p className="truncate text-sm">{a.title}</p><p className={atrasada ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{formatarDataHoraCurta(a.due_date)}{atrasada && ", atrasada"}</p></li>;
              })}
            </ul>
          </Bloco>
        )}
      </>}

      {outrosCanais.length > 0 && (
        <Bloco titulo="Também conversou por">
          <div className="flex flex-wrap gap-2">
            {outrosCanais.map((o) => {
              const I = ICONE_CANAL[o.canal];
              return <Button key={o.key} variant="outline" size="sm" onClick={() => onAbrirConversa(o)}><I aria-hidden="true" />{ROTULO_CANAL[o.canal]}</Button>;
            })}
          </div>
        </Bloco>
      )}
    </aside>
  );
}

/** Nome de quem escreveu, para virar contato. */
export function CadastrarContato({ conversa, onFechar, onCadastrado }: { conversa: Conversa; onFechar: () => void; onCadastrado: (contactId: string) => void }) {
  const cadastrar = useCadastrarDaConversa();
  const [nome, setNome] = useState("");
  const salvar = () => {
    if (!nome.trim() || cadastrar.isPending) return;
    cadastrar.mutate({ canal: conversa.canal, identidade: conversa.identidade, nome: nome.trim() }, { onSuccess: onCadastrado });
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !cadastrar.isPending) onFechar(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cadastrar contato</DialogTitle>
          <DialogDescription>{conversa.canal === "whatsapp" ? formatarTelefone(conversa.identidade) : conversa.identidade}</DialogDescription>
        </DialogHeader>
        <form id="cadastrar-contato" onSubmit={(e) => { e.preventDefault(); salvar(); }} className="space-y-1.5">
          <Label htmlFor="nome-do-contato">Nome completo</Label>
          <Input id="nome-do-contato" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} />
          {cadastrar.isError && <p role="alert" className="text-xs text-destructive">{mensagemErro(cadastrar.error)}</p>}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={cadastrar.isPending}>Cancelar</Button>
          <Button type="submit" form="cadastrar-contato" disabled={!nome.trim() || cadastrar.isPending}>{cadastrar.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}Cadastrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
