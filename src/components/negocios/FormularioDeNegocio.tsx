import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CamposExtras } from "@/components/crm/CamposExtras";
import { SeletorDeContato } from "@/components/crm/SeletorDeContato";
import { avisar } from "@/components/padrao/avisar";
import { CampoDeValor } from "@/components/padrao/CampoDeValor";
import { SeletorComBusca } from "@/components/padrao/SeletorComBusca";
import { etapasEmOrdem, ROTULO_DA_TEMPERATURA, temColunaTemperatura, TEMPERATURAS } from "@/components/negocios/sinais";
import { useAuth } from "@/contexts/AuthContext";
import { useCamposPersonalizados } from "@/hooks/queries/useCamposPersonalizados";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { useContactsPicker } from "@/hooks/queries/useContacts";
import { useCreateDeal, useUpdateDeal } from "@/hooks/queries/useDeals";
import { useMembers } from "@/hooks/queries/useMembers";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useOrg } from "@/hooks/useOrg";
import { useFechamento, useRascunho } from "@/hooks/useRascunho";
import { useToast } from "@/hooks/use-toast";
import { contactsApi } from "@/lib/api/contacts";
import type { DealWithRelations } from "@/lib/api/deals";
import { obrigatorioFaltando, valoresDe, type ValoresExtras } from "@/lib/campos-extras";
import { mensagemErro } from "@/lib/erro-supabase";
import { MOEDAS, lerNumero } from "@/lib/formato";
import { voltarParaCa } from "@/lib/voltar";

type Etapa = Database["public"]["Tables"]["pipeline_stages"]["Row"];

/** O que já se sabe ao criar a partir da ficha de alguém ou da busca. */
export type NegocioInicial = { title?: string; contact_id?: string | null; company_id?: string | null };

type Campos = {
  title: string;
  value: number | null;
  currency: string;
  stage_id: string | null;
  contact_id: string | null;
  company_id: string | null;
  owner_id: string | null;
  close_date: string;
  /** Texto: vazio quer dizer "a chance da etapa", que é diferente de 0%. */
  probability: string;
  /** Ausente quando o banco não tem a coluna: mandá-la daria 42703. */
  temperatura?: string | null;
};

/**
 * Criar e editar negócio, no quadro e na página do negócio.
 *
 * Morava dentro do Pipeline, então na página do negócio não havia como trocar o
 * responsável, a previsão ou o contato: era preciso voltar ao quadro e achar o cartão.
 */
export function FormularioDeNegocio({ aberto, onFechar, negocio, etapas, etapaInicial, inicial, funis, comTemperatura = false, onCriado }: {
  aberto: boolean;
  onFechar: () => void;
  /** Ausente: cria um novo. */
  negocio?: DealWithRelations | null;
  /** Do funil do negócio (ou do funil aberto, ao criar). */
  etapas: Etapa[];
  etapaInicial?: string | null;
  inicial?: NegocioInicial;
  /** Com mais de um, as etapas aparecem agrupadas por funil: criar fora do quadro não tem um funil aberto. */
  funis?: { id: string; name: string }[];
  comTemperatura?: boolean;
  onCriado?: (id: string) => void;
}) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: contatos = [] } = useContactsPicker();
  const { data: empresas = [] } = useCompanies();
  const { data: membros = [] } = useMembers();
  const { mutateAsync: createDeal } = useCreateDeal();
  const { mutateAsync: updateDeal } = useUpdateDeal();

  const campos = useCamposPersonalizados("deals");
  const [extras, setExtras] = useState<ValoresExtras>({});
  /** A moeda escolhida em Configurações → Empresa. */
  const { data: organizacao } = useOrganizacao();
  const moedaPadrao = typeof organizacao?.settings.currency === "string" ? organizacao.settings.currency : "BRL";

  const editando = !!negocio;
  const emOrdem = useMemo(() => etapasEmOrdem(etapas), [etapas]);
  const opcoesDeEmpresa = useMemo(() => empresas.map((c) => ({ valor: c.id, rotulo: c.name, busca: c.domain })), [empresas]);
  const [form, setForm] = useState<Campos>(() => camposDe(negocio, etapaInicial ?? null, moedaPadrao, inicial));
  const [criarContato, setCriarContato] = useState(false);
  const [salvando, setSalvando] = useState(false);
  /** O que já foi criado numa tentativa que falhou no meio: tentar de novo não duplica a pessoa. */
  const jaCriados = useRef<{ contato: string | null; negocio: string | null }>({ contato: null, negocio: null });
  const mudar = (patch: Partial<Campos>) => setForm((f) => ({ ...f, ...patch }));
  const fechamento = useFechamento(onFechar);
  const { comecar } = useRascunho(fechamento, { form, extras, criarContato }, { ativo: aberto, ocupado: salvando });

  // Só ao ABRIR: o negócio é refeito a cada atualização da lista, e recomeçar o formulário
  // ali apagaria o que a pessoa está digitando.
  const primeiraEtapa = etapaInicial ?? emOrdem[0]?.id ?? null;
  useEffect(() => {
    if (!aberto) return;
    const campos = camposDe(negocio, primeiraEtapa, moedaPadrao, inicial);
    const valores = valoresDe(negocio?.campos_extras);
    setForm(campos);
    setExtras(valores);
    setCriarContato(false);
    comecar({ form: campos, extras: valores, criarContato: false });
    jaCriados.current = { contato: null, negocio: null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const etapa = emOrdem.find((e) => e.id === form.stage_id);
  const chanceDaEtapa = Number(etapa?.win_probability) || 0;
  const encerrado = editando && (negocio.status ?? "open") !== "open";

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !form.title.trim() || salvando) return;
    const faltando = obrigatorioFaltando(campos, extras);
    if (faltando) {
      toast({ title: `Preencha “${faltando.field_label}”`, description: "O campo é obrigatório.", variant: "destructive" });
      return;
    }
    setSalvando(true);
    const dados = {
      title: form.title.trim(),
      value: form.value ?? 0,
      currency: form.currency,
      stage_id: form.stage_id,
      probability: Math.min(100, Math.round(lerNumero(form.probability) ?? 0)),
      close_date: form.close_date || null,
      company_id: form.company_id,
      ...("temperatura" in form ? { temperatura: form.temperatura ?? null } : {}),
      ...(campos.length > 0 ? { campos_extras: extras as Json } : {}),
    };
    let criado: string | null = null;
    try {
      if (negocio) {
        await updateDeal({ id: negocio.id, deal: { ...dados, contact_id: form.contact_id, owner_id: form.owner_id } });
      } else {
        /*
         * CRIAR A PESSOA JUNTO, sem acabar com dois negócios.
         *
         * O gatilho `contato_entra_no_funil` cria um negócio A CADA contato inserido
         * (migração 20260826170000). Criar o contato e depois inserir o negócio do
         * formulário produziria DOIS. Então: cria o contato, deixa o gatilho fazer o
         * negócio, e ATUALIZA esse negócio com o que o formulário pediu.
         */
        const owner_id = form.owner_id || user?.id || null;
        let contactId = form.contact_id;
        let negocioDoGatilho = jaCriados.current.negocio;
        if (criarContato && !contactId) {
          contactId = jaCriados.current.contato;
          if (!contactId) {
            const [primeiro, ...resto] = dados.title.replace(/\s+/g, " ").split(" ");
            const novo = await contactsApi.create({
              org_id: orgId,
              first_name: primeiro,
              last_name: resto.join(" ") || null,
              // `lifecycle_stage`, NUNCA `status`: no INSERT o status legado manda, e a
              // pessoa nasceria "qualificada" sem ninguém ter qualificado (CLAUDE.md).
              lifecycle_stage: "lead",
              owner_id,
            });
            contactId = novo.id;
            jaCriados.current.contato = novo.id;
          }
          if (!negocioDoGatilho) {
            const { data: doGatilho } = await supabase
              .from("deals")
              .select("id")
              .eq("contact_id", contactId)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            negocioDoGatilho = (doGatilho?.id as string | undefined) ?? null;
            jaCriados.current.negocio = negocioDoGatilho;
          }
        }
        if (negocioDoGatilho) {
          await updateDeal({ id: negocioDoGatilho, deal: { ...dados, contact_id: contactId, owner_id } });
        } else {
          criado = (await createDeal({ ...dados, org_id: orgId, status: "open", contact_id: contactId, owner_id }))?.id ?? null;
        }
        criado = criado ?? negocioDoGatilho;
        // A pessoa nova precisa aparecer no seletor e na tela de Contatos.
        if (criarContato) qc.invalidateQueries({ queryKey: ["contacts"] });
      }
      const id = criado;
      avisar({
        titulo: editando ? "Negócio atualizado" : "Negócio criado",
        detalhe: !editando && criarContato && !form.contact_id ? "O contato foi criado junto." : undefined,
        acao: id ? { rotulo: "Abrir", aoClicar: () => navigate(`/deals/${id}`, { state: voltarParaCa() }) } : undefined,
      });
      onFechar();
      if (id) onCriado?.(id);
    } catch (erro: unknown) {
      toast({ title: "Não foi possível salvar o negócio", description: mensagemErro(erro), variant: "destructive" });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
    <Sheet open={aberto} onOpenChange={(o) => !o && fechamento.fechar()}>
      <SheetContent className="sm:max-w-md">
        <form onSubmit={salvar} className="flex min-h-full flex-1 flex-col gap-4">
          <SheetHeader>
            <SheetTitle>{editando ? "Editar negócio" : "Novo negócio"}</SheetTitle>
            <SheetDescription>{editando ? "As mudanças valem para toda a equipe." : "Só o título é obrigatório."}</SheetDescription>
          </SheetHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="negocio-titulo">Título</Label>
              <Input id="negocio-titulo" autoFocus={!editando} value={form.title} onChange={(e) => mudar({ title: e.target.value })} placeholder="Ex.: Plano anual · Mercado Vitória" />
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="negocio-valor">Valor</Label>
                <CampoDeValor id="negocio-valor" valor={form.value} moeda={form.currency} onChange={(value) => mudar({ value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="negocio-moeda">Moeda</Label>
                <Select value={form.currency} onValueChange={(currency) => mudar({ currency })}>
                  <SelectTrigger id="negocio-moeda"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MOEDAS.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="negocio-etapa">Etapa</Label>
              <Select value={form.stage_id ?? ""} onValueChange={(stage_id) => mudar({ stage_id })}>
                <SelectTrigger id="negocio-etapa"><SelectValue placeholder="Selecionar etapa" /></SelectTrigger>
                <SelectContent>
                  {funis && funis.length > 1
                    ? funis.map((f) => (
                      <SelectGroup key={f.id}>
                        <SelectLabel>{f.name}</SelectLabel>
                        {emOrdem.filter((s) => s.pipeline_id === f.id).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectGroup>
                    ))
                    : emOrdem.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="negocio-contato">Contato</Label>
              <SeletorDeContato
                id="negocio-contato"
                contatos={contatos}
                valor={form.contact_id || "none"}
                aoMudar={(v) => mudar({ contact_id: v === "none" ? null : v })}
                permitirNenhum
              />
              {/* Só quando FAZ SENTIDO: negócio novo, com título e sem contato. Permanente,
                  seria ruído; marcada num negócio que já tem pessoa, criaria uma duplicada. */}
              {!editando && !form.contact_id && !!form.title.trim() && (
                <label className="flex cursor-pointer items-start gap-2.5 pt-1.5">
                  <Checkbox checked={criarContato} onCheckedChange={(v) => setCriarContato(v === true)} className="mt-0.5" />
                  <span className="min-w-0 flex-1 text-sm">
                    Criar o contato “{form.title.trim()}”
                    <span className="block text-xs text-muted-foreground">Entra em Contatos como lead, já ligado a este negócio.</span>
                  </span>
                </label>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="negocio-empresa">Empresa</Label>
              <SeletorComBusca
                id="negocio-empresa"
                opcoes={opcoesDeEmpresa}
                valor={form.company_id || "none"}
                aoMudar={(v) => mudar({ company_id: v === "none" ? null : v })}
                permitirNenhum
                rotuloNenhum="Nenhuma"
                textoDaBusca="Buscar empresa"
                textoVazio="Nenhuma empresa encontrada."
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="negocio-responsavel">Responsável</Label>
              <Select value={form.owner_id || "none"} onValueChange={(v) => mudar({ owner_id: v === "none" ? null : v })}>
                <SelectTrigger id="negocio-responsavel"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{editando ? "Ninguém" : "Você"}</SelectItem>
                  {membros.map((m) => <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="negocio-fechamento">{encerrado ? "Fechado em" : "Previsão de fechamento"}</Label>
                <Input id="negocio-fechamento" type="date" value={form.close_date} onChange={(e) => mudar({ close_date: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="negocio-chance">Chance de ganho (%)</Label>
                <Input id="negocio-chance" inputMode="numeric" value={form.probability} maxLength={3}
                  onChange={(e) => mudar({ probability: e.target.value.replace(/\D/g, "") })}
                  placeholder={chanceDaEtapa > 0 ? `${chanceDaEtapa} (da etapa)` : "Sem chance definida"} />
              </div>
            </div>
            {comTemperatura && (
              <div className="space-y-1.5">
                <Label htmlFor="negocio-temperatura">Temperatura</Label>
                <Select value={form.temperatura || "none"} onValueChange={(v) => mudar({ temperatura: v === "none" ? null : v })}>
                  <SelectTrigger id="negocio-temperatura"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem classificação</SelectItem>
                    {TEMPERATURAS.map((t) => <SelectItem key={t} value={t}>{ROTULO_DA_TEMPERATURA[t]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <CamposExtras campos={campos} valores={extras} onChange={(k, v) => setExtras((x) => ({ ...x, [k]: v }))} />
          </div>
          <SheetFooter className="mt-auto">
            <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={salvando}>Cancelar</Button>
            <Button type="submit" disabled={!form.title.trim() || salvando}>
              {salvando && <Loader2 className="animate-spin" />}{editando ? "Salvar" : "Criar negócio"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
    {fechamento.pergunta}
    </>
  );
}

function camposDe(d: DealWithRelations | null | undefined, etapaInicial: string | null, moeda: string, inicial?: NegocioInicial): Campos {
  if (!d) {
    return {
      title: inicial?.title ?? "", value: null, currency: moeda, stage_id: etapaInicial,
      contact_id: inicial?.contact_id ?? null, company_id: inicial?.company_id ?? null,
      owner_id: null, close_date: "", probability: "",
    };
  }
  return {
    title: d.title,
    value: d.value === null ? null : Number(d.value),
    currency: d.currency || "BRL",
    stage_id: d.stage_id,
    contact_id: d.contact_id,
    company_id: d.company_id,
    owner_id: d.owner_id,
    close_date: d.close_date?.slice(0, 10) ?? "",
    probability: Number(d.probability) > 0 ? String(d.probability) : "",
    ...(temColunaTemperatura(d) ? { temperatura: d.temperatura ?? null } : {}),
  };
}
