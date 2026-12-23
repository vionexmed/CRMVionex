import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";
import { useAuth } from "@/contexts/AuthContext";
import {
  Popover, PopoverContent, PopoverTrigger,
} from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Bell, Clock, Check, MessageCircle, UserPlus } from "@/components/icones";
import { useAcao } from "@/hooks/useAcao";
import { gravar } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";
import type { Database } from "@/integrations/supabase/types";
import { formatarDataHoraCurta, formatarTempoRelativo } from "@/lib/formato";
import { ATIVIDADE_ICONE } from "@/lib/atividade-tipos";
import { nomeDoContato } from "@/lib/contato-formato";
import { CLASSE_DO_BOTAO_DA_BARRA, classeDoItemDaLateral } from "@/components/layout/navegacao";

type Activity = Database["public"]["Tables"]["activities"]["Row"];

type LeadNovo = {
  id: string;
  nome: string;
  created_at: string;
};

/** O cliente perguntou pela página do orçamento e ninguém respondeu ainda. */
type Duvida = { id: string; numero: number; titulo: string | null; pergunta_em: string };

/**
 * Até quando os leads já foram vistos, por organização.
 *
 * Em localStorage e não em tabela: é preferência de UMA aba de UMA pessoa, do
 * mesmo tipo que a coluna colapsada da lateral. Uma tabela nova exigiria RLS,
 * migração e limpeza, para guardar um instante que ninguém audita.
 */
const chaveVistos = (orgId: string) => `vionex:leads-vistos:${orgId}`;

function lerVistos(orgId: string): string {
  try {
    const salvo = localStorage.getItem(chaveVistos(orgId));
    if (salvo) return salvo;
  } catch {
    // Janela privada, site data bloqueado. Sem memória, o padrão é "agora": o
    // sininho começa limpo em vez de anunciar a base inteira.
  }
  const agora = new Date().toISOString();
  try { localStorage.setItem(chaveVistos(orgId), agora); } catch { /* idem */ }
  return agora;
}

/**
 * O sino, na barra do celular ou como item da lateral (`naLateral`): leads que chegaram e atividades que vencem hoje ou já
 * venceram, com o total de não lidos sobre o ícone.
 */
export function NotificationBell({ naLateral = false, recolhida = false }: { naLateral?: boolean; recolhida?: boolean }) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const agir = useAcao();
  const navigate = useNavigate();
  const [pending, setPending] = useState<Activity[]>([]);
  const [leads, setLeads] = useState<LeadNovo[]>([]);
  const [duvidas, setDuvidas] = useState<Duvida[]>([]);
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const buscar = useCallback(async () => {
    if (!orgId || !user) return;

    const hoje = new Date();
    hoje.setHours(23, 59, 59, 999);

    const desde = lerVistos(orgId);

    const [{ data: atividades }, { data: novos }, { data: perguntas }] = await Promise.all([
      supabase
        .from("activities")
        .select("*")
        .eq("org_id", orgId)
        .eq("user_id", user.id)
        .is("completed_at", null)
        .lte("due_date", hoje.toISOString())
        .order("due_date", { ascending: true })
        .limit(20),

      // Lead que chegou desde a última olhada.
      //
      // `importado_em IS NULL` é o filtro que importa: planilha importada não é
      // notícia. Quem cola 500 linhas sabe que colou -- anunciá-las faria o
      // sininho gritar por um trabalho que a própria pessoa acabou de fazer, e
      // enterraria o lead que chegou de verdade.
      //
      // A base de contatos é da organização inteira (20260909120000), então o
      // sininho anuncia lead novo para todo mundo -- inclusive o que caiu na
      // mão de outra pessoa. É o ponto: a equipe fica sabendo que entrou.
      supabase
        .from("contacts")
        .select("id, first_name, last_name, created_at")
        .eq("org_id", orgId)
        .eq("lifecycle_stage", "lead")
        .gt("created_at", desde)
        .is("metadata->>importado_em", null)
        .order("created_at", { ascending: false })
        .limit(20),

      supabase
        .from("orcamentos")
        .select("id, numero, titulo, pergunta_em")
        .eq("org_id", orgId)
        .or(`owner_id.eq.${user.id},owner_id.is.null`)
        .not("pergunta_em", "is", null)
        .order("pergunta_em", { ascending: true })
        .limit(20),
    ]);

    setPending(atividades || []);
    setDuvidas((perguntas || []) as Duvida[]);
    setLeads(
      (novos || []).map((c) => ({
        id: c.id as string,
        nome: nomeDoContato(c.first_name as string, c.last_name as string | null),
        created_at: c.created_at as string,
      })),
    );
  }, [orgId, user]);

  useEffect(() => { void buscar(); }, [buscar]);

  // A cada 60s. Não abro assinatura de realtime: uma para `contacts` da
  // organização inteira custa uma conexão aberta por aba, e sessenta segundos é
  // resposta de sobra para um sininho.
  useEffect(() => {
    const t = setInterval(() => { void buscar(); }, 60_000);
    return () => clearInterval(t);
  }, [buscar]);

  const concluir = async (id: string) => {
    await agir(() => gravar(supabase.from("activities").update({ completed_at: new Date().toISOString() }).eq("id", id)),
      { ok: "Atividade concluída", erro: "Não foi possível concluir a atividade" });
    void buscar();
  };

  const marcarTudoLido = () => {
    setDismissed(new Set([...pending, ...duvidas].map((p) => p.id)));
    // Os leads saem de vez: a marca de "visto" avança, então eles não voltam no
    // próximo ciclo. Atividade pendente continua pendente -- ela some quando é
    // concluída, não quando é lida.
    if (orgId) {
      try { localStorage.setItem(chaveVistos(orgId), new Date().toISOString()); } catch { /* ignorado */ }
    }
    setLeads([]);
  };

  const naoLidas = [...pending, ...duvidas].filter((p) => !dismissed.has(p.id)).length + leads.length;
  const vazio = pending.length === 0 && leads.length === 0 && duvidas.length === 0;
  const rotuloAcessivel = naoLidas > 0 ? `Notificações: ${naoLidas > 99 ? "mais de 99" : naoLidas} não lidas` : "Notificações";

  const atrasada = (a: Activity) => a.due_date && new Date(a.due_date) < new Date();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            {/* O total vai no NOME ACESSÍVEL; quem olha vê o número sobre o ícone. */}
            {naLateral
              ? <button type="button" aria-label={rotuloAcessivel} className={classeDoItemDaLateral(open)}>
                <Bell aria-hidden="true" filled={open} className="h-5 w-5 shrink-0" />
                <span className="vx-lateral-aberta truncate">Notificações</span>
                {naoLidas > 0 && <span aria-hidden="true" className="vx-lateral-aberta ml-auto text-xs font-semibold tabular-nums text-sidebar-muted">{naoLidas > 99 ? "99+" : naoLidas}</span>}
                {naoLidas > 0 && <span aria-hidden="true" className="vx-lateral-recolhida absolute left-[1.375rem] top-1 h-2 w-2 rounded-full bg-primary ring-2 ring-sidebar" />}
              </button>
              : <button type="button" aria-label={rotuloAcessivel} className={cn(CLASSE_DO_BOTAO_DA_BARRA, "max-md:h-11 max-md:w-11")}>
                <Bell aria-hidden="true" filled={open} className="h-5 w-5" />
                {naoLidas > 0 && <span aria-hidden="true" className="vx-contador absolute left-1/2 top-1 max-md:top-2">{naoLidas > 99 ? "99+" : naoLidas}</span>}
              </button>}
          </PopoverTrigger>
        </TooltipTrigger>
        {(!naLateral || recolhida) && <TooltipContent side={naLateral ? "right" : "bottom"} sideOffset={8}>Notificações</TooltipContent>}
      </Tooltip>
      <PopoverContent align="end" side={naLateral ? "right" : "bottom"} sideOffset={8} className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <span className="text-sm font-semibold">Notificações</span>
          {!vazio && (
            <button onClick={marcarTudoLido} className="text-xs text-primary hover:underline">
              Marcar tudo como lido
            </button>
          )}
        </div>

        <div className="max-h-[min(70dvh,30rem)] overflow-y-auto">
          {vazio && (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Nada novo por aqui
            </div>
          )}

          {/* Quem perguntou está esperando resposta para decidir: vem antes de tudo. */}
          {duvidas.map((d) => (
            <button
              key={d.id}
              onClick={() => { setOpen(false); navigate(`/orcamentos?id=${d.id}`); }}
              className={cn("flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-2", dismissed.has(d.id) && "opacity-50")}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-warning-soft">
                <MessageCircle className="h-4 w-4 text-warning" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">Dúvida no orçamento {d.numero}</p>
                <p className="truncate text-xs text-muted-foreground">{formatarTempoRelativo(d.pergunta_em)}{d.titulo && `, ${d.titulo}`}</p>
              </div>
              {!dismissed.has(d.id) && <span aria-label="Não lida" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
            </button>
          ))}

          {/* Depois os leads: é o que acabou de chegar e ninguém viu ainda. */}
          {leads.map((l) => (
            <button
              key={l.id}
              onClick={() => {
                setOpen(false);
                navigate("/contacts?estagio=lead");
              }}
              className="flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left transition-colors last:border-0 hover:bg-surface-2"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent">
                <UserPlus className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{l.nome}</p>
                <p className="text-xs text-muted-foreground">
                  Novo lead · {formatarTempoRelativo(l.created_at)}
                </p>
              </div>
              {/* Lead só some ao marcar como visto: enquanto está na lista é não lido. */}
              <span aria-label="Não lido" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
            </button>
          ))}

          {pending.map((a) => {
            const Icone = ATIVIDADE_ICONE[a.type];
            const venceu = atrasada(a);
            const lida = dismissed.has(a.id);
            return (
              <div
                key={a.id}
                className={cn("flex items-start gap-3 border-b border-border px-4 py-3 transition-colors last:border-0", lida && "opacity-50")}
              >
                <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-md", venceu ? "bg-destructive-soft" : "bg-accent")}>
                  <Icone className={cn("h-4 w-4", venceu ? "text-destructive" : "text-primary")} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{a.title}</p>
                  <p className={cn("text-xs", venceu ? "font-medium text-destructive" : "text-muted-foreground")}>
                    <Clock className="mr-0.5 inline h-2.5 w-2.5" />
                    {a.due_date ? formatarDataHoraCurta(a.due_date) : "Sem data"}
                    {venceu && " · Atrasada"}
                  </p>
                </div>
                {!lida && <span aria-label="Não lida" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />}
                <button
                  onClick={() => concluir(a.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-success-soft hover:text-success"
                  title="Marcar como concluído"
                  aria-label="Marcar como concluído"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
