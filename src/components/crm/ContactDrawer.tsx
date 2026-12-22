import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ConsentimentoDoContato } from "@/components/crm/ConsentimentoDoContato";
import { BlocoDeDados, LinhaDeNegocio } from "@/components/crm/Ficha";
import { FormularioDoContato, type DadosNoMetadata } from "@/components/crm/FormularioDoContato";
import { LinhaDeAtividade } from "@/components/crm/LinhaDeAtividade";
import { EstagioSelo, OrigemSelo } from "@/components/clientes/CelulasDeCliente";
import { LoadingState, ErrorState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { PageTabs } from "@/components/layout/PageTabs";
import { BarraDeMensagem } from "@/components/padrao";
import { Edit2, Loader2, MessageSquare, ShieldOff } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetFooter, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useDeleteActivities, useUpdateActivity } from "@/hooks/queries/useActivities";
import { useCamposPersonalizados } from "@/hooks/queries/useCamposPersonalizados";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { ATIVIDADE_JA_ACONTECEU, ATIVIDADE_ROTULO, ATIVIDADE_TIPOS_MANUAIS } from "@/lib/atividade-tipos";
import { obrigatorioFaltando, textoDoCampo, valoresDe, type ValoresExtras } from "@/lib/campos-extras";
import {
  CADASTRO_FIELDS, faixaPacientesDe, getContactOrigin, INTERESSE_EDUCACAO_LABELS, POTENCIAL_LABELS,
  type InteresseEducacao, type LifecycleStage, type PotencialNivel,
} from "@/lib/contact-options";
import { formatarEmail, formatarTelefone, nomeDoContato } from "@/lib/contato-formato";
import { gravar, mensagemErro } from "@/lib/erro-supabase";
import { formatarData, formatarDataHora } from "@/lib/formato";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Company = Database["public"]["Tables"]["companies"]["Row"];
type Deal = Database["public"]["Tables"]["deals"]["Row"];
type Activity = Database["public"]["Tables"]["activities"]["Row"];
type ActivityType = Database["public"]["Enums"]["activity_type"];
type Stage = Database["public"]["Tables"]["pipeline_stages"]["Row"];

interface ContactDrawerProps {
  contact: Contact | null;
  onClose: () => void;
  onUpdate: () => void;
  companies: Company[];
}

/**
 * Placeholder das abas de relacionados: carregando, falhou, ou vazio de fato.
 *
 * Estava declarado DENTRO do render do drawer -- tipo novo a cada render, o que
 * remonta o bloco a cada atualização de estado do componente inteiro. E
 * reimplementava à mão o spinner e o bloco de erro que `LoadingState` e
 * `ErrorState` já fazem, em formato levemente diferente dos dois.
 *
 * A ordem importa e é a mesma dos primitivos: erro ANTES de vazio. "Nenhum
 * negócio vinculado" era exibido enquanto a consulta rodava E quando ela
 * falhava -- nos dois casos a tela afirmava um fato que não conhecia, e um
 * vendedor decidindo abordar alguém "que não tem negócio aberto" merece saber
 * que a lista não carregou.
 */
function EstadoLista({
  vazio,
  carregando,
  falhou,
  onTentarNovamente,
}: {
  vazio: string;
  carregando: boolean;
  falhou: boolean;
  onTentarNovamente: () => void;
}) {
  if (carregando) return <LoadingState linhas={2} />;
  if (falhou) return <ErrorState descricao="" onTentarNovamente={onTentarNovamente} className="py-6" />;
  return <p className="py-6 text-center text-sm text-muted-foreground">{vazio}</p>;
}

const texto = (v: Json | undefined) => (typeof v === "string" ? v : "");

/** O que a edição tira de `metadata`. A origem é a CRUA, não o rótulo do selo: gravar "Importação"
 *  por cima apagaria o nome da planilha de onde a pessoa veio. */
const metadataEditavel = (m: ValoresExtras): DadosNoMetadata => ({
  pais: texto(m.pais), cidade: texto(m.cidade), interesse: texto(m.interesse),
  empresa_manual: texto(m.empresa_manual), source: texto(m.source),
});

const linkExterno = (url: string) => (/^https?:/i.test(url) ? url : `https://${url}`);

export function ContactDrawer({ contact: recebido, onClose, onUpdate, companies }: ContactDrawerProps) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const campos = useCamposPersonalizados("contacts");
  const atualizarAtividade = useUpdateActivity();
  const excluirAtividades = useDeleteActivities();

  /** O que acabou de ser gravado: quem abre a gaveta pelo negócio passa uma cópia que não se atualiza. */
  const [salvo, setSalvo] = useState<Contact | null>(null);
  useEffect(() => setSalvo(null), [recebido]);
  const contact = salvo ?? recebido;
  const contactId = recebido?.id;
  const contactOrg = recebido?.org_id;

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Partial<Contact>>({});
  const [phoneValid, setPhoneValid] = useState(true);
  const [meta, setMeta] = useState<DadosNoMetadata>(() => metadataEditavel({}));
  const [extras, setExtras] = useState<ValoresExtras>({});
  const [consentimento, setConsentimento] = useState<"sair" | "voltar" | null>(null);

  const [activities, setActivities] = useState<Activity[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [activityForm, setActivityForm] = useState({ type: "note" as ActivityType, title: "", body: "" });
  const [activitySaving, setActivitySaving] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const activitySavingRef = useRef(false);
  const activityTitleRef = useRef<HTMLInputElement>(null);
  // Carregando e falhou eram indistinguíveis de "não tem nada".
  const [carregando, setCarregando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  const fetchRelated = useCallback(async () => {
    if (!contactId || !contactOrg) return;
    setCarregando(true);
    setFalhou(false);
    const [aRes, dRes, sRes] = await Promise.all([
      // O histórico de um contato antigo cresce sem parar. A gaveta mostra as
      // mais recentes, então cortar pelo fim não esconde nada que estivesse
      // visível.
      supabase.from("activities").select("*").eq("contact_id", contactId)
        .order("created_at", { ascending: false }).limit(500),
      supabase.from("deals").select("*").eq("contact_id", contactId)
        .order("created_at", { ascending: false }).limit(200),
      supabase.from("pipeline_stages").select("*").eq("org_id", contactOrg).order("order"),
    ]);
    // O erro era descartado aqui: `dRes.data || []` transforma falha em lista
    // vazia, e a aba Negócios passava a afirmar que a pessoa não tem negócio
    // nenhum -- afirmação que ela não tinha como sustentar. Um vendedor
    // decidindo abordar alguém "que não tem negócio aberto" merece saber que a
    // consulta falhou.
    const erro = aRes.error || dRes.error || sRes.error;
    if (erro) {
      setFalhou(true);
      setCarregando(false);
      return;
    }
    setActivities(aRes.data || []);
    setDeals(dRes.data || []);
    setStages(sRes.data || []);
    setCarregando(false);
  }, [contactId, contactOrg]);

  // Só quando muda a PESSOA: a lista é relida ao vivo, e recomeçar a cada releitura
  // apagaria o que está sendo digitado.
  useEffect(() => {
    if (!contactId) return;
    setEditing(false);
    setConsentimento(null);
    void fetchRelated();
  }, [contactId, fetchRelated]);

  const metadata = useMemo(() => valoresDe(contact?.metadata), [contact?.metadata]);

  const editar = () => {
    if (!contact) return;
    setForm(contact);
    setMeta(metadataEditavel(metadata));
    setExtras(Object.fromEntries(campos.map((c) => [c.field_key, metadata[c.field_key]])));
    setPhoneValid(true);
    setEditing(true);
  };

  /** Grava e passa a mostrar a linha que o banco devolveu. */
  const gravarContato = async (patch: Database["public"]["Tables"]["contacts"]["Update"]) => {
    setSalvo(await gravar(supabase.from("contacts").update(patch).eq("id", contact!.id).select().single()) as Contact);
    onUpdate();
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!contact || saving) return;
    if (!form.first_name?.trim()) {
      toast({ title: "O nome não pode ficar vazio", variant: "destructive" });
      return;
    }
    if (!phoneValid) {
      toast({ title: "Telefone inválido", description: "Corrija o telefone antes de salvar.", variant: "destructive" });
      return;
    }
    const faltando = obrigatorioFaltando(campos, extras);
    if (faltando) {
      toast({ title: `Preencha “${faltando.field_label}”`, description: "O campo é obrigatório.", variant: "destructive" });
      return;
    }
    const existingMeta = metadata;
    setSaving(true);
    const ok = await agir(() => gravarContato({
      first_name: form.first_name!.trim(),
      last_name: form.last_name?.trim() || null,
      email: form.email?.trim() || null,
      phone: form.phone || null,
      title: form.title || null,
      lifecycle_stage: form.lifecycle_stage as LifecycleStage,
      linkedin_url: form.linkedin_url?.trim() || null,
      company_id: form.company_id || null,
      pacientes_mes_min: form.pacientes_mes_min ?? null,
      pacientes_mes_max: form.pacientes_mes_max ?? null,
      usa_ondas_choque: form.usa_ondas_choque ?? null,
      equipamento_atual: form.equipamento_atual?.trim() || null,
      potencial_compra: form.potencial_compra || null,
      potencial_aluguel: form.potencial_aluguel || null,
      interesse_educacao: form.interesse_educacao || null,
      metadata: {
        ...existingMeta,
        ...extras,
        pais: meta.pais,
        cidade: meta.cidade,
        interesse: meta.interesse,
        empresa_manual: meta.empresa_manual,
        // Vazio apaga a chave em vez de gravar "": `getContactOrigin` trata as duas igual
        // ("Manual"), e uma chave vazia sobrando no JSON confunde quem for depurar.
        source: meta.source || undefined,
      } as Json,
    }), { ok: "Contato atualizado", erro: "Não foi possível salvar o contato" });
    setSaving(false);
    if (ok) setEditing(false);
  };

  const addActivity = async () => {
    if (!orgId || !contact || !activityForm.title.trim() || activitySavingRef.current) return;
    activitySavingRef.current = true;
    setActivitySaving(true);
    setActivityError(null);
    // O negócio ABERTO da pessoa, quando há um só.
    //
    // Gravava apenas `contact_id`, então a atividade não aparecia no card do
    // kanban -- que junta por `deal_id`. Era o espelho do defeito de DealDetail,
    // que gravava só `deal_id` e sumia do painel.
    //
    // Só vincula quando não há ambiguidade: com dois negócios abertos, escolher
    // um seria adivinhar, e adivinhar errado é pior que deixar sem vínculo. O
    // gatilho de entrada garante um negócio por contato, então o caso comum é
    // exatamente um.
    const abertos = deals.filter((d) => d.status === "open");
    const negocioUnico = abertos.length === 1 ? abertos[0].id : null;

    try {
      const { error } = await supabase.from("activities").insert({
        org_id: orgId, contact_id: contact.id, type: activityForm.type,
        title: activityForm.title, body: activityForm.body, user_id: user?.id,
        deal_id: negocioUnico,
        // Mesma correção de DealDetail.addActivity: este formulário registra o que
        // aconteceu (não tem campo de prazo), e sem completed_at a ligação não era
        // contada em "Abordagens realizadas" e ficava pendente para sempre na tela
        // de Atividades. `task` fica de fora -- é o que falta fazer.
        completed_at: ATIVIDADE_JA_ACONTECEU.includes(activityForm.type)
          ? new Date().toISOString()
          : null,
      });
      if (error) throw error;
      setActivityForm({ type: "note", title: "", body: "" });
      void fetchRelated();
      toast({ title: "Atividade adicionada" });
    } catch (error) {
      const description = mensagemErro(error);
      setActivityError(description);
      toast({ title: "Erro ao adicionar atividade", description, variant: "destructive" });
      activityTitleRef.current?.focus();
    } finally {
      activitySavingRef.current = false;
      setActivitySaving(false);
    }
  };

  /*
    Corrigir e apagar pelos hooks, e não por `supabase` cru como o resto desta
    gaveta faz: eles invalidam o cache de atividades E o de negócios. Sem isso,
    apagar uma nota de teste aqui deixaria a tela de Atividades e a última
    interação do card do kanban mostrando a linha apagada até alguém recarregar.
  */
  const salvarAtividade = async (id: string, patch: { title: string; body: string | null }) => {
    await atualizarAtividade.mutateAsync({ id, activity: patch });
    fetchRelated();
  };

  const excluirAtividade = async (id: string) => {
    await excluirAtividades.mutateAsync([id]);
    fetchRelated();
  };

  if (!contact) return null;

  const nome = nomeDoContato(contact.first_name, contact.last_name);
  const empresa = companies.find((c) => c.id === contact.company_id)?.name || texto(metadata.empresa_manual);
  const digitos = (contact.phone ?? "").split("@")[0].replace(/\D/g, "");
  const notas = activities.filter((a) => a.type === "note");

  return (
    <Sheet open onOpenChange={(open) => !open && !saving && onClose()}>
      <SheetContent aria-describedby={undefined} className="p-0 sm:max-w-[520px] sm:p-0">
        <div className="border-b border-border px-6 pb-4 pt-6">
          <div className="flex items-start gap-3 pr-10">
            <Iniciais nome={nome} tamanho="lg" />
            <div className="min-w-0 flex-1">
              <SheetTitle className="break-words">{nome}</SheetTitle>
              {(contact.title || empresa) && <p className="text-sm text-muted-foreground">{[contact.title, empresa].filter(Boolean).join(" · ")}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <EstagioSelo stage={contact.lifecycle_stage} />
                <OrigemSelo metadata={contact.metadata} />
              </div>
            </div>
          </div>
          {!editing && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" onClick={editar}><Edit2 aria-hidden="true" />Editar</Button>
              {/* A conversa tem a chave `whatsapp:<contact_id>`; sem mensagem ainda, a tela abre
                  sem conversa, e o link do WhatsApp no telefone cobre o primeiro contato. */}
              {digitos && (
                <Button variant="outline" asChild>
                  <Link to={`/atendimento?thread=${encodeURIComponent(`whatsapp:${contact.id}`)}`} onClick={onClose}>
                    <MessageSquare aria-hidden="true" />Abrir conversa
                  </Link>
                </Button>
              )}
              {!contact.descadastrado_em && (
                <Button variant="ghost" onClick={() => setConsentimento("sair")}><ShieldOff aria-hidden="true" />Remover da lista</Button>
              )}
            </div>
          )}
          {/* Fora das abas de propósito: é restrição legal, e precisa ser vista ANTES de ligar. */}
          {contact.descadastrado_em && (
            <BarraDeMensagem tom="perigo" Icone={ShieldOff} className="mt-4"
              acao={<Button size="sm" variant="outline" className="mr-1 shrink-0" onClick={() => setConsentimento("voltar")}>Novo consentimento</Button>}>
              <span className="font-semibold">Pediu para não receber contato.</span>{" "}
              {[formatarDataHora(contact.descadastrado_em), contact.descadastrado_motivo].filter(Boolean).join(" · ")}
            </BarraDeMensagem>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSave} className="flex flex-1 flex-col px-6 pt-5">
            <FormularioDoContato form={form} mudar={(p) => setForm((f) => ({ ...f, ...p }))} meta={meta} mudarMeta={(p) => setMeta((m) => ({ ...m, ...p }))}
              companies={companies} campos={campos} extras={extras} mudarExtra={(k, v) => setExtras((e) => ({ ...e, [k]: v }))}
              onTelefone={(phone, valido) => { setForm((f) => ({ ...f, phone })); setPhoneValid(valido || !phone); }} />
            <SheetFooter className="mt-auto pb-4">
              <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancelar</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 aria-hidden="true" className="animate-spin" />}Salvar</Button>
            </SheetFooter>
          </form>
        ) : (
        <Tabs defaultValue="overview" className="px-6 pb-6 pt-2">
          <PageTabs
            abas={[
              { valor: "overview", rotulo: "Visão geral" },
              { valor: "activities", rotulo: "Atividades" },
              { valor: "deals", rotulo: "Negócios" },
              { valor: "notes", rotulo: "Notas" },
            ]}
          />

          <TabsContent value="overview" className="mt-5 space-y-6">
            <BlocoDeDados titulo="Dados do contato" itens={[
              ["Telefone", contact.phone && (
                <span className="flex flex-wrap items-center gap-x-3">
                  <span className="tabular-nums">{formatarTelefone(contact.phone)}</span>
                  {digitos && <a href={`https://wa.me/${digitos.startsWith("55") ? digitos : `55${digitos}`}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">WhatsApp</a>}
                </span>
              )],
              ["E-mail", contact.email && <a href={`mailto:${contact.email}`} className="text-primary hover:underline">{formatarEmail(contact.email)}</a>],
              ["Empresa", empresa],
              ["Especialidade", contact.title],
              ["Localização", [texto(metadata.cidade), texto(metadata.pais)].filter(Boolean).join(", ")],
              ["LinkedIn", contact.linkedin_url && <a href={linkExterno(contact.linkedin_url)} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Abrir perfil</a>],
              ["Interesse", texto(metadata.interesse)],
              ...campos.map((c): [string, string] => [c.field_label, textoDoCampo(c, metadata[c.field_key])]),
              ["Origem", getContactOrigin(metadata).label],
              ["Criado em", contact.created_at && formatarData(contact.created_at)],
              // Separa "entrou hoje pelo formulário" de "estava numa lista de dois meses atrás".
              ["Importado em", metadata.importado_em && formatarData(texto(metadata.importado_em))],
            ]} />

            <BlocoDeDados titulo="Potencial além do equipamento" itens={[
              ["Pacientes por mês", faixaPacientesDe(contact.pacientes_mes_min, contact.pacientes_mes_max)?.label],
              ["Usa ondas de choque", contact.usa_ondas_choque === null || contact.usa_ondas_choque === undefined ? null : contact.usa_ondas_choque ? "Sim" : "Não"],
              ["Equipamento atual", contact.equipamento_atual],
              ["Compra", contact.potencial_compra && (POTENCIAL_LABELS[contact.potencial_compra as PotencialNivel] ?? contact.potencial_compra)],
              ["Aluguel", contact.potencial_aluguel && (POTENCIAL_LABELS[contact.potencial_aluguel as PotencialNivel] ?? contact.potencial_aluguel)],
              // 'nenhum' é resposta, mas não vale uma linha: só o interesse de fato importa aqui.
              ["Educação médica", contact.interesse_educacao && contact.interesse_educacao !== "nenhum"
                && (INTERESSE_EDUCACAO_LABELS[contact.interesse_educacao as InteresseEducacao] ?? contact.interesse_educacao)],
            ]} />

            {/* Do formulário de captação. Cidade e interesse já estão acima. */}
            <BlocoDeDados titulo="Dados do cadastro" itens={CADASTRO_FIELDS
              .filter((f) => f.key !== "cidade" && f.key !== "interesse")
              .map((f) => [f.label, texto(metadata[f.key])])} />
          </TabsContent>

          {/* Activities */}
          <TabsContent value="activities" className="mt-4 space-y-4">
            <div className="space-y-2">
              <div className="flex gap-2">
                <Select disabled={activitySaving} value={activityForm.type} onValueChange={(v) => setActivityForm({ ...activityForm, type: v as ActivityType })}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {/* A lista compartilhada. Esta cópia escrevia "Email" sem
                        hífen, enquanto o resto do CRM escreve "E-mail" -- a
                        divergência exata que `atividade-tipos.ts` existe para
                        acabar. E `MANUAIS` exclui orçamento, que o sistema grava. */}
                    {ATIVIDADE_TIPOS_MANUAIS.map((t) => (
                      <SelectItem key={t} value={t}>{ATIVIDADE_ROTULO[t]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input ref={activityTitleRef} readOnly={activitySaving} aria-label="Título da atividade" aria-invalid={!!activityError} aria-describedby={activityError ? "activity-save-error" : undefined} placeholder="Título" value={activityForm.title} onChange={(e) => setActivityForm({ ...activityForm, title: e.target.value })} />
              </div>
              <Textarea readOnly={activitySaving} aria-label="Descrição da atividade" placeholder="Descrição..." value={activityForm.body} onChange={(e) => setActivityForm({ ...activityForm, body: e.target.value })} rows={2} />
              {activityError && <p id="activity-save-error" role="alert" className="text-sm text-destructive">{activityError}</p>}
              <Button size="sm" onClick={addActivity} disabled={activitySaving || !activityForm.title.trim()} aria-busy={activitySaving}>
                {activitySaving ? "Adicionando…" : "Adicionar"}
              </Button>
            </div>
            <div>
              {activities.map((a) => (
                <LinhaDeAtividade
                  key={a.id}
                  atividade={a}
                  aoSalvar={(patch) => salvarAtividade(a.id, patch)}
                  aoExcluir={() => excluirAtividade(a.id)}
                />
              ))}
              {activities.length === 0 && <EstadoLista vazio="Nenhuma atividade" carregando={carregando} falhou={falhou} onTentarNovamente={fetchRelated} />}
            </div>
          </TabsContent>

          <TabsContent value="deals" className="-mx-2 mt-3">
            {deals.map((d) => <LinhaDeNegocio key={d.id} negocio={d} etapas={stages} />)}
            {deals.length === 0 && <EstadoLista vazio="Nenhum negócio vinculado" carregando={carregando} falhou={falhou} onTentarNovamente={fetchRelated} />}
          </TabsContent>

          <TabsContent value="notes" className="mt-3">
            {notas.map((a) => (
              <LinhaDeAtividade
                key={a.id}
                atividade={a}
                mostrarTipo={false}
                aoSalvar={(patch) => salvarAtividade(a.id, patch)}
                aoExcluir={() => excluirAtividade(a.id)}
              />
            ))}
            {notas.length === 0 && <EstadoLista vazio="Nenhuma nota" carregando={carregando} falhou={falhou} onTentarNovamente={fetchRelated} />}
          </TabsContent>
        </Tabs>
        )}

        <ConsentimentoDoContato
          acao={consentimento} nome={nome} onFechar={() => setConsentimento(null)}
          onSair={(motivo) => agir(() => gravarContato({ descadastrado_em: new Date().toISOString(), descadastrado_motivo: motivo }),
            { ok: "Contato removido da lista", detalhe: "Sequências e automações pararam para esta pessoa.", erro: "Não foi possível registrar" })}
          // O motivo antigo sai junto: ele explicava uma recusa que não vale mais.
          onVoltar={() => agir(() => gravarContato({ descadastrado_em: null, descadastrado_motivo: null }),
            { ok: "Novo consentimento registrado", erro: "Não foi possível registrar" })}
        />
      </SheetContent>
    </Sheet>
  );
}
