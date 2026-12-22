import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { Calendar, Check, Loader2, MoreHorizontal, RotateCcw, Trash2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { GravacaoDaLigacao } from "@/components/ligacao/GravacaoDaLigacao";
import { TipoDeAtividade } from "@/components/atividades/TipoDeAtividade";
import { textoDeAtraso } from "@/components/atividades/prazo";
import { AbasSegmentadas } from "@/components/padrao/AbasSegmentadas";
import { BotaoDeIcone } from "@/components/padrao/Controles";
import { ConfirmarExclusao } from "@/components/padrao/ConfirmarExclusao";
import type { TipoParaRegistrar } from "@/components/negocios/acoes-rapidas";
import { quandoCompleto } from "@/components/negocios/sinais";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateActivity, useDeleteActivities, useUpdateActivity } from "@/hooks/queries/useActivities";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import type { Activity } from "@/lib/api/activities";
import type { DealWithRelations } from "@/lib/api/deals";
import {
  aconteceuEm, ATIVIDADE_ICONE, ATIVIDADE_JA_ACONTECEU, ATIVIDADE_ROTULO, ATIVIDADE_TIPOS_MANUAIS, type ActivityType,
} from "@/lib/atividade-tipos";
import { formatarDataHoraCurta } from "@/lib/formato";
import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";

/** Tipos que se agendam (têm "Quando"). Os outros só registram o que já houve. */
const TIPOS_COM_QUANDO: ActivityType[] = ["task", "meeting", "call"];

/** `?registrar=` que as ações rápidas do painel do quadro mandam para cá. */
const PARA_REGISTRAR: TipoParaRegistrar[] = ["note", "call", "task"];

const TITULO_POR_TIPO: Partial<Record<ActivityType, string>> = {
  note: "Resumo da nota", call: "Assunto da ligação", email: "Assunto do e-mail", meeting: "Assunto da reunião", task: "O que precisa ser feito",
};

/** Quantos registros aparecem antes de "Mostrar todos". */
const VISIVEIS = 15;

/** Pendente é o que tem prazo ou é tarefa. Registro antigo sem conclusão gravada é histórico. */
const estaPendente = (a: Activity) => !a.completed_at && (!!a.due_date || a.type === "task");

/** Registrar uma atividade no negócio, o que falta fazer e o que já aconteceu. */
export function HistoricoDoNegocio({ deal, atividades, carregando, onReagendar }: {
  deal: DealWithRelations;
  atividades: Activity[];
  carregando: boolean;
  onReagendar: (a: Activity) => void;
}) {
  const { data: membros = [] } = useMembers();
  const agir = useAcao();
  const { mutateAsync: atualizar } = useUpdateActivity();
  const { mutateAsync: excluir } = useDeleteActivities();
  const [paraExcluir, setParaExcluir] = useState<Activity | null>(null);
  const [verTodas, setVerTodas] = useState(false);

  const pendentes = atividades.filter(estaPendente)
    .sort((a, b) => (a.due_date ? Date.parse(a.due_date) : Infinity) - (b.due_date ? Date.parse(b.due_date) : Infinity));
  const feitas = atividades.filter((a) => !estaPendente(a)).sort((a, b) => aconteceuEm(b) - aconteceuEm(a));
  const autorDe = (a: Activity) => (a.user_id ? membros.find((m) => m.id === a.user_id)?.name ?? null : null);

  const alternarConclusao = (a: Activity) => {
    void agir(
      () => atualizar({ id: a.id, activity: { completed_at: a.completed_at ? null : new Date().toISOString() } }),
      {
        ok: a.completed_at ? "Atividade reaberta" : "Atividade concluída", erro: "Não foi possível atualizar a atividade",
        desfazer: () => atualizar({ id: a.id, activity: { completed_at: a.completed_at } }),
      },
    );
  };

  return (
    <div className="space-y-4">
      <RegistrarAtividade key={deal.id} deal={deal} />

      {pendentes.length > 0 && (
        <Card>
          <CardHeader><CardTitle>A fazer</CardTitle></CardHeader>
          <ul className="divide-y divide-border pb-1">
            {pendentes.map((a) => {
              const vencida = !!a.due_date && Date.parse(a.due_date) < Date.now();
              return (
                <Linha key={a.id} atividade={a} acoes={
                  <>
                    <Button variant="ghost" size="sm" onClick={() => alternarConclusao(a)} aria-label={`Concluir ${a.title}`}>
                      <Check /><span className="max-sm:hidden">Concluir</span>
                    </Button>
                    <MenuDaLinha titulo={a.title}>
                      <DropdownMenuItem onSelect={() => onReagendar(a)}><Calendar />{a.due_date ? "Reagendar" : "Definir prazo"}</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setParaExcluir(a)} className="text-destructive"><Trash2 />Excluir</DropdownMenuItem>
                    </MenuDaLinha>
                  </>
                }>
                  {ATIVIDADE_ROTULO[a.type]}
                  {a.due_date ? <> · {quandoCompleto(a.due_date)}</> : " · sem prazo"}
                  {vencida && <span className="font-semibold text-destructive"> · {textoDeAtraso(a.due_date!)}</span>}
                </Linha>
              );
            })}
          </ul>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Histórico</CardTitle></CardHeader>
        {carregando ? (
          <CardContent className="space-y-3">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 rounded-md" />)}
          </CardContent>
        ) : feitas.length === 0 ? (
          <CardContent>
            <p className="text-sm text-muted-foreground">Nada registrado ainda. Anote acima a primeira conversa com o cliente.</p>
          </CardContent>
        ) : (
          <>
            <ul className="divide-y divide-border pb-1">
              {(verTodas ? feitas : feitas.slice(0, VISIVEIS)).map((a) => (
                <Linha key={a.id} atividade={a} historico={atividades} acoes={
                  <MenuDaLinha titulo={a.title}>
                    {/* Reabrir só o que tinha o que fazer: nota não volta a ser pendente. */}
                    {a.completed_at && (a.due_date || a.type === "task") && (
                      <DropdownMenuItem onSelect={() => alternarConclusao(a)}><RotateCcw />Reabrir</DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => setParaExcluir(a)} className="text-destructive"><Trash2 />Excluir</DropdownMenuItem>
                  </MenuDaLinha>
                }>
                  {[ATIVIDADE_ROTULO[a.type], formatarDataHoraCurta(a.completed_at ?? a.created_at), autorDe(a)].filter(Boolean).join(" · ")}
                </Linha>
              ))}
            </ul>
            {!verTodas && feitas.length > VISIVEIS && (
              <div className="border-t border-border p-2">
                <Button variant="ghost" size="sm" className="w-full" onClick={() => setVerTodas(true)}>Mostrar todos ({feitas.length})</Button>
              </div>
            )}
          </>
        )}
      </Card>

      <ConfirmarExclusao
        aberto={!!paraExcluir}
        titulo="Excluir esta atividade?"
        onConfirmar={async () => {
          if (await agir(() => excluir([paraExcluir!.id]), { ok: "Atividade excluída", erro: "Não foi possível excluir a atividade" })) setParaExcluir(null);
        }}
        onFechar={() => setParaExcluir(null)}
      >
        “{paraExcluir?.title}” sai do histórico do negócio. Não dá para desfazer.
      </ConfirmarExclusao>
    </div>
  );
}

/* ── Registrar ─────────────────────────────────────────────────────────────── */

function RegistrarAtividade({ deal }: { deal: DealWithRelations }) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const agir = useAcao();
  const { mutateAsync: criar, isPending } = useCreateActivity();
  // Guardado por negócio: abrir a ficha do contato ou outra página no meio da nota não a apaga.
  const chaveDoRascunho = `negocio:${deal.id}`;
  const [activityForm, setActivityForm] = useState(() => lerRascunho(chaveDoRascunho, { type: "note" as ActivityType, title: "", body: "", quando: "" }));
  useEffect(() => {
    guardarRascunho(chaveDoRascunho, activityForm.title.trim() || activityForm.body.trim() ? activityForm : null);
  }, [chaveDoRascunho, activityForm]);
  const titulo = useRef<HTMLInputElement>(null);

  // Vindo do painel do quadro com `?registrar=call`: abre direto no tipo, com o cursor no
  // título. O parâmetro sai da URL em seguida, senão recarregar repetiria o atalho.
  const [searchParams, setSearchParams] = useSearchParams();
  const { state } = useLocation();
  const naUrl = searchParams.get("registrar") as TipoParaRegistrar | null;
  useEffect(() => {
    if (!naUrl || !PARA_REGISTRAR.includes(naUrl)) return;
    setActivityForm((f) => ({ ...f, type: naUrl }));
    // Depois do render: o campo "Quando" pode aparecer e empurrar o título.
    requestAnimationFrame(() => {
      titulo.current?.scrollIntoView({ block: "center" });
      titulo.current?.focus({ preventScroll: true });
    });
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("registrar");
      return next;
      // O `state` diz para onde voltar: sem repeti-lo, "Pipeline" levava ao quadro sem os filtros.
    }, { replace: true, state });
  }, [naUrl, setSearchParams, state]);

  // "Quando" só faz sentido para o que se agenda. Nota e e-mail registram algo que já
  // aconteceu, e um prazo neles viraria um vencimento que ninguém cumpre.
  const agendavel = TIPOS_COM_QUANDO.includes(activityForm.type);
  // Com prazo, o item é agendamento; sem, é registro. Mesma regra de Activities.
  const comPrazo = agendavel && !!activityForm.quando;
  const nome = ATIVIDADE_ROTULO[activityForm.type].toLowerCase();
  const rotulo = activityForm.type === "task" ? "Criar tarefa" : comPrazo ? `Agendar ${nome}` : `Registrar ${nome}`;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !activityForm.title.trim() || isPending) return;
    const ok = await agir(() => criar({
      org_id: orgId,
      deal_id: deal.id,
      // O contato TAMBÉM: o painel junta por `contact_id`, e só com `deal_id` toda
      // atividade registrada aqui aparecia lá como "Sem lead vinculado".
      contact_id: deal.contact_id,
      type: activityForm.type,
      title: activityForm.title.trim(),
      body: activityForm.body.trim() || null,
      user_id: user?.id,
      // Sem gravar a conclusão, a ligação registrada aqui não contava em "Abordagens
      // realizadas" e ficava pendente para sempre em Atividades. `task` fica de fora:
      // tarefa é o que falta fazer. Com "Quando" preenchido é agendamento, e reunião
      // marcada para sexta não pode contar como feita hoje.
      due_date: comPrazo ? new Date(activityForm.quando).toISOString() : null,
      completed_at: !comPrazo && ATIVIDADE_JA_ACONTECEU.includes(activityForm.type) ? new Date().toISOString() : null,
    }), { ok: comPrazo || activityForm.type === "task" ? "Adicionada em A fazer" : "Registrada no histórico", erro: "Não foi possível registrar a atividade" });
    if (ok) setActivityForm((f) => ({ type: f.type, title: "", body: "", quando: "" }));
  };

  return (
    <Card>
      <div className="vx-respiro border-b border-border !py-1">
        <AbasSegmentadas
          rotulo="Tipo de atividade"
          valor={activityForm.type}
          onChange={(v) => setActivityForm({ ...activityForm, type: v as ActivityType })}
          abas={ATIVIDADE_TIPOS_MANUAIS.map((t) => {
            const Icone = ATIVIDADE_ICONE[t];
            return { valor: t, rotulo: ATIVIDADE_ROTULO[t], icone: <Icone aria-hidden="true" className="h-4 w-4 max-sm:hidden" /> };
          })}
        />
      </div>
      <form onSubmit={salvar} className="vx-respiro space-y-3">
        <Input ref={titulo} aria-label="Título" placeholder={TITULO_POR_TIPO[activityForm.type]} value={activityForm.title}
          onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} />
        <Textarea aria-label="Detalhes" placeholder="Detalhes (opcional)" rows={2} value={activityForm.body}
          onChange={(e) => setActivityForm({ ...activityForm, body: e.target.value })} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {agendavel ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 max-sm:w-full">
              <Label htmlFor="atividade-quando">Quando</Label>
              <Input id="atividade-quando" type="datetime-local" className="w-52 max-sm:flex-1" value={activityForm.quando}
                onChange={(e) => setActivityForm({ ...activityForm, quando: e.target.value })} />
              {!activityForm.quando && (
                <span className="text-xs text-muted-foreground">
                  {activityForm.type === "task" ? "Opcional" : "Em branco, fica como já realizada"}
                </span>
              )}
            </div>
          ) : <span />}
          <Button type="submit" disabled={!activityForm.title.trim() || isPending} className="max-sm:w-full">
            {isPending && <Loader2 className="animate-spin" />}{rotulo}
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ── Linha ─────────────────────────────────────────────────────────────────── */

function Linha({ atividade: a, historico, children, acoes }: { atividade: Activity; historico?: Activity[]; children: React.ReactNode; acoes: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 px-[var(--respiro)] py-3">
      <TipoDeAtividade tipo={a.type} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold">{a.title}</p>
        <p className="text-xs text-muted-foreground">{children}</p>
        {a.body && <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-foreground">{a.body}</p>}
        {historico && <GravacaoDaLigacao atividade={a} historico={historico} />}
      </div>
      <div className="-my-0.5 -mr-1.5 flex shrink-0 items-center">{acoes}</div>
    </li>
  );
}

function MenuDaLinha({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <BotaoDeIcone icone={<MoreHorizontal />} aria-label={`Mais ações de ${titulo}`} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
