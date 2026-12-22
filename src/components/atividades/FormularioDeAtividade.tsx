import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Trash2 } from "@/components/icones";
import { AbasSegmentadas, Campo, SeletorComBusca } from "@/components/padrao";
import { SeletorDeContato } from "@/components/crm/SeletorDeContato";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateActivity, useUpdateActivity } from "@/hooks/queries/useActivities";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useFechamento, useRascunho } from "@/hooks/useRascunho";
import type { Activity } from "@/lib/api/activities";
import {
  ATIVIDADE_JA_ACONTECEU, ATIVIDADE_ROTULO, ATIVIDADE_TIPOS_MANUAIS, type ActivityType,
} from "@/lib/atividade-tipos";
import { formatarDataHora, paraCampoDeDataHora } from "@/lib/formato";

type Contato = { id: string; first_name: string; last_name?: string | null; email?: string | null; company_id: string | null };
type Negocio = { id: string; title: string; contact_id: string | null; company_id: string | null };
type Empresa = { id: string; name: string };

/** O que cada tipo pede. `orcamento` não entra: quem grava é o sistema, no link público. */
const TEXTOS: Partial<Record<ActivityType, { titulo: string; exemplo: string; corpo: string; prazo?: string }>> = {
  note: { titulo: "Assunto", exemplo: "Ex.: Preferências do cliente", corpo: "Nota" },
  call: { titulo: "Assunto da ligação", exemplo: "Ex.: Confirmar proposta", corpo: "O que foi conversado", prazo: "Data e hora" },
  email: { titulo: "Assunto do e-mail", exemplo: "Ex.: Envio do catálogo", corpo: "Resumo do e-mail" },
  meeting: { titulo: "Nome da reunião", exemplo: "Ex.: Demonstração do ultrassom", corpo: "Pauta", prazo: "Data e hora" },
  task: { titulo: "O que precisa ser feito", exemplo: "Ex.: Enviar material técnico", corpo: "Detalhes", prazo: "Prazo" },
};

type Campos = {
  tipo: ActivityType; titulo: string; corpo: string; quando: string;
  negocio: string; contato: string; responsavel: string; concluida: boolean;
};

/** O que já se sabe ao criar a partir de um negócio ou de um contato. */
export type AtividadeInicial = { tipo?: ActivityType; titulo?: string; contato?: string | null; negocio?: string | null };

/** `"none"` no responsável: "Você" ao criar, "Ninguém" ao editar. */
const camposDe = (a: Activity | null, dia: Date | null, inicial?: AtividadeInicial): Campos => a ? {
  tipo: a.type, titulo: a.title, corpo: a.body ?? "", quando: a.due_date ? paraCampoDeDataHora(a.due_date) : "",
  negocio: a.deal_id ?? "none", contato: a.contact_id ?? "none", responsavel: a.user_id ?? "none", concluida: !!a.completed_at,
} : {
  tipo: inicial?.tipo ?? "task", titulo: inicial?.titulo ?? "", corpo: "", quando: dia ? paraCampoDeDataHora(dia) : "",
  negocio: inicial?.negocio ?? "none", contato: inicial?.contato ?? "none", responsavel: "none", concluida: false,
};

/** Criar e editar atividade. */
export function FormularioDeAtividade({ aberto, onFechar, atividade, dia = null, inicial, contatos, negocios, empresas, onExcluir }: {
  aberto: boolean;
  onFechar: () => void;
  /** Ausente: cria uma nova. */
  atividade: Activity | null;
  /** Prazo sugerido ao criar a partir de um dia do calendário. */
  dia?: Date | null;
  inicial?: AtividadeInicial;
  contatos: Contato[];
  negocios: Negocio[];
  empresas: Empresa[];
  /** Só na edição. */
  onExcluir?: (a: Activity) => void;
}) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const agir = useAcao();
  const { data: membros = [] } = useMembers();
  const { mutateAsync: criar } = useCreateActivity();
  const { mutateAsync: atualizar } = useUpdateActivity();
  const [form, setForm] = useState<Campos>(() => camposDe(atividade, dia, inicial));
  const [salvando, setSalvando] = useState(false);
  const mudar = (parte: Partial<Campos>) => setForm((f) => ({ ...f, ...parte }));
  const fechamento = useFechamento(onFechar);
  const { comecar } = useRascunho(fechamento, form, { ativo: aberto, ocupado: salvando });

  // Só ao abrir ou trocar de atividade: a lista se atualiza por baixo, e recomeçar o
  // formulário ali apagaria o que a pessoa está digitando.
  const id = atividade?.id;
  useEffect(() => {
    if (!aberto) return;
    const campos = camposDe(atividade, dia, inicial);
    setForm(campos);
    comecar(campos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, id]);

  const editando = !!atividade;
  const doSistema = form.tipo === "orcamento";
  const textos = TEXTOS[form.tipo] ?? { titulo: "Título", exemplo: "", corpo: "Detalhes" };
  const negocio = negocios.find((n) => n.id === form.negocio);
  /** O negócio já tem uma pessoa: a atividade é dela, sem escolha para errar. */
  const contatoDoNegocio = negocio?.contact_id ?? null;
  const contatoId = contatoDoNegocio ?? (form.contato === "none" ? null : form.contato);
  const contato = contatos.find((c) => c.id === contatoId);
  const empresaId = negocio?.company_id ?? contato?.company_id ?? (contatoId || negocio ? null : atividade?.company_id ?? null);
  const empresa = empresas.find((e) => e.id === empresaId);
  const contatosPossiveis = negocio?.company_id
    ? contatos.filter((c) => c.company_id === negocio.company_id || !c.company_id)
    : contatos;
  /** Nota e e-mail não pedem prazo; se já há um, o campo aparece em vez de gravar (ou apagar) escondido. */
  const pedePrazo = !!textos.prazo || !!form.quando;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !form.titulo.trim() || salvando) return;
    const dados = {
      type: form.tipo,
      title: form.titulo.trim(),
      body: form.corpo.trim() || null,
      due_date: form.quando ? new Date(form.quando).toISOString() : null,
      deal_id: negocio?.id ?? (form.negocio === "none" ? null : form.negocio),
      contact_id: contatoId,
      company_id: empresaId,
    };
    const agora = new Date().toISOString();
    // Sem prazo = registro do que aconteceu; com prazo = agendamento. Sem isto a mesma
    // ligação ficava pendente aqui e contava na hora quando registrada no negócio. Só ao
    // CRIAR: na edição a conclusão é da caixa, e é decisão de quem clica.
    const jaAconteceu = !form.quando && ATIVIDADE_JA_ACONTECEU.includes(form.tipo);

    setSalvando(true);
    const deuCerto = await agir(
      () => atividade
        ? atualizar({
          id: atividade.id,
          activity: {
            ...dados,
            user_id: form.responsavel === "none" ? null : form.responsavel,
            completed_at: form.concluida ? atividade.completed_at ?? agora : null,
          },
        })
        : criar({
          ...dados, org_id: orgId,
          user_id: form.responsavel === "none" ? user?.id : form.responsavel,
          ...(jaAconteceu ? { completed_at: agora } : {}),
        }),
      {
        ok: editando ? "Atividade atualizada" : jaAconteceu ? "Atividade registrada" : "Atividade criada",
        erro: "Não foi possível salvar a atividade",
      },
    );
    setSalvando(false);
    if (deuCerto) onFechar();
  };

  return (
    <>
    <Sheet open={aberto} onOpenChange={(o) => !o && fechamento.fechar()}>
      <SheetContent
        className="sm:max-w-md"
        // Ao editar, o foco vai para a gaveta: o primeiro campo abriria o teclado do celular.
        onOpenAutoFocus={(e) => { if (editando) { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); } }}
      >
        <form onSubmit={salvar} className="flex min-h-full flex-1 flex-col gap-4">
          <SheetHeader>
            <SheetTitle>{editando ? "Editar atividade" : "Nova atividade"}</SheetTitle>
            <SheetDescription>
              {doSistema ? "Registrada pelo sistema quando o cliente abriu ou respondeu o orçamento."
                : editando ? `Registrada em ${formatarDataHora(atividade.created_at)}.`
                  : "Registre o que já aconteceu ou agende o que falta fazer."}
            </SheetDescription>
          </SheetHeader>

          <div className="space-y-4">
            {!doSistema && (
              <AbasSegmentadas
                rotulo="Tipo de atividade"
                valor={form.tipo}
                onChange={(tipo) => mudar({ tipo: tipo as ActivityType })}
                abas={ATIVIDADE_TIPOS_MANUAIS.map((t) => ({ valor: t, rotulo: ATIVIDADE_ROTULO[t] }))}
              />
            )}
            <Campo rotulo={textos.titulo}>
              <Input autoFocus={!editando} value={form.titulo} placeholder={textos.exemplo} onChange={(e) => mudar({ titulo: e.target.value })} />
            </Campo>
            {pedePrazo && (
              <Campo
                rotulo={textos.prazo ?? "Prazo"}
                ajuda={!editando && form.tipo !== "task" && !form.quando ? "Sem data, fica registrada como feita agora." : undefined}
              >
                <Input type="datetime-local" value={form.quando} onChange={(e) => mudar({ quando: e.target.value })} />
              </Campo>
            )}
            <Campo rotulo={textos.corpo}>
              <Textarea rows={form.tipo === "note" ? 6 : 3} value={form.corpo} onChange={(e) => mudar({ corpo: e.target.value })} />
            </Campo>
            <Campo rotulo="Negócio">
              {(p) => (
                <SeletorComBusca
                  {...p}
                  opcoes={negocios.map((n) => ({ valor: n.id, rotulo: n.title }))}
                  valor={form.negocio}
                  aoMudar={(v) => mudar({ negocio: v, contato: negocios.find((n) => n.id === v)?.contact_id ?? form.contato })}
                  permitirNenhum rotuloNenhum="Nenhum" textoDaBusca="Buscar negócio" textoVazio="Nenhum negócio encontrado."
                />
              )}
            </Campo>
            <Campo rotulo="Contato" ajuda={contatoDoNegocio ? "É o contato do negócio." : empresa ? `Empresa: ${empresa.name}` : undefined}>
              {(p) => (
                <SeletorDeContato
                  {...p} contatos={contatosPossiveis} valor={contatoId ?? "none"} aoMudar={(contato) => mudar({ contato })}
                  permitirNenhum disabled={!!contatoDoNegocio}
                />
              )}
            </Campo>
            <Campo rotulo="Responsável">
              {(p) => (
                <Select value={form.responsavel} onValueChange={(responsavel) => mudar({ responsavel })}>
                  <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{editando ? "Ninguém" : "Você"}</SelectItem>
                    {membros.map((m) => <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </Campo>
            {editando && (
              <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox checked={form.concluida} onCheckedChange={(v) => mudar({ concluida: v === true })} />
                Concluída
                {form.concluida && atividade.completed_at && (
                  <span className="text-xs text-muted-foreground">em {formatarDataHora(atividade.completed_at)}</span>
                )}
              </label>
            )}
          </div>

          <SheetFooter className="mt-auto">
            {editando && onExcluir && (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto" disabled={salvando} onClick={() => onExcluir(atividade)}>
                <Trash2 />Excluir
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={salvando}>Cancelar</Button>
            <Button type="submit" disabled={!form.titulo.trim() || salvando}>
              {salvando && <Loader2 className="animate-spin" />}{editando ? "Salvar" : "Criar atividade"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
    {fechamento.pergunta}
    </>
  );
}
