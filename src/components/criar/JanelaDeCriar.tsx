import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { FormularioDeAtividade } from "@/components/atividades/FormularioDeAtividade";
import { CompanyCreateModal } from "@/components/crm/CompanyCreateModal";
import { ContactCreateModal } from "@/components/crm/ContactCreateModal";
import { EmailComposeModal } from "@/components/crm/EmailComposeModal";
import { FormularioDeNegocio } from "@/components/negocios/FormularioDeNegocio";
import { etapasEmOrdem } from "@/components/negocios/sinais";
import { ConstrutorDeOrcamento } from "@/components/orcamentos/ConstrutorDeOrcamento";
import { avisar } from "@/components/padrao/avisar";
import { useCompanies } from "@/hooks/queries/useCompanies";
import { useAllContacts } from "@/hooks/queries/useContacts";
import { useDealsPicker } from "@/hooks/queries/useDeals";
import { usePipelines, usePipelineStages } from "@/hooks/queries/usePipelines";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";
import { invalidarPainel } from "@/lib/invalidar-painel";
import type { Criar } from "./criar";

type Janela<T extends Criar["tipo"]> = { pedido: Extract<Criar, { tipo: T }>; aberta: boolean; onFechar: () => void };

/** A janela certa para o que se pediu. Cada uma lê só o que precisa. */
export function JanelaDeCriar({ pedido, ...janela }: { pedido: Criar; aberta: boolean; onFechar: () => void }) {
  switch (pedido.tipo) {
    case "contato": return <NovoContato pedido={pedido} {...janela} />;
    case "empresa": return <NovaEmpresa pedido={pedido} {...janela} />;
    case "negocio": return <NovoNegocio pedido={pedido} {...janela} />;
    case "atividade": return <NovaAtividade pedido={pedido} {...janela} />;
    case "orcamento": return <NovoOrcamento pedido={pedido} {...janela} />;
    case "email": return <NovoEmail pedido={pedido} {...janela} />;
  }
}

const mudarAberta = (onFechar: () => void) => (aberta: boolean) => { if (!aberta) onFechar(); };

/** Quem está vendo uma lista por baixo da janela precisa ver nela o que acabou de criar. */
function useReler() {
  const qc = useQueryClient();
  const { orgId } = useOrg();
  return (...listas: string[]) => {
    for (const lista of listas) void qc.invalidateQueries({ queryKey: [lista] });
    invalidarPainel(qc, orgId);
  };
}

function NovoContato({ pedido, aberta, onFechar }: Janela<"contato">) {
  const { data: empresas = [] } = useCompanies();
  const reler = useReler();
  return (
    <ContactCreateModal open={aberta} onOpenChange={mudarAberta(onFechar)} companies={empresas}
      nomeInicial={pedido.nome} empresaInicial={pedido.empresa}
      // O contato novo entra no funil sozinho, então os negócios também mudam.
      onCreated={() => reler("contacts", "companies", "deals")} />
  );
}

function NovaEmpresa({ pedido, aberta, onFechar }: Janela<"empresa">) {
  const reler = useReler();
  return <CompanyCreateModal open={aberta} onOpenChange={mudarAberta(onFechar)} nomeInicial={pedido.nome} onCreated={() => reler("companies")} />;
}

function NovoNegocio({ pedido, aberta, onFechar }: Janela<"negocio">) {
  const funis = usePipelines();
  const etapas = usePipelineStages();
  const reler = useReler();
  const { toast } = useToast();
  const erro = funis.error ?? etapas.error;
  // Sem as etapas o negócio nasceria fora do funil: melhor não abrir do que criar errado.
  useEffect(() => {
    if (!erro) return;
    toast({ title: "Não foi possível abrir o novo negócio", description: mensagemErro(erro), variant: "destructive" });
    onFechar();
  }, [erro, onFechar, toast]);
  /** Os funis vêm com o padrão da empresa na frente. */
  const primeira = useMemo(() => {
    const doPadrao = (etapas.data ?? []).filter((e) => e.pipeline_id === funis.data?.[0]?.id);
    return etapasEmOrdem(doPadrao.length > 0 ? doPadrao : etapas.data ?? [])[0]?.id ?? null;
  }, [etapas.data, funis.data]);
  if (!etapas.data || !funis.data) return null;
  return (
    <FormularioDeNegocio aberto={aberta} onFechar={onFechar} etapas={etapas.data} etapaInicial={primeira} funis={funis.data}
      inicial={{ title: pedido.titulo, contact_id: pedido.contato, company_id: pedido.empresa }}
      onCriado={() => reler("contacts", "companies")} />
  );
}

function NovaAtividade({ pedido, aberta, onFechar }: Janela<"atividade">) {
  const { data: contatos = [] } = useAllContacts();
  const { data: negocios = [] } = useDealsPicker();
  const { data: empresas = [] } = useCompanies();
  return (
    <FormularioDeAtividade aberto={aberta} onFechar={onFechar} atividade={null} contatos={contatos} negocios={negocios} empresas={empresas}
      inicial={{ tipo: pedido.atividade, titulo: pedido.titulo, contato: pedido.contato, negocio: pedido.negocio }} />
  );
}

function NovoOrcamento({ pedido, aberta, onFechar }: Janela<"orcamento">) {
  const navigate = useNavigate();
  return (
    <ConstrutorDeOrcamento aberto={aberta} aoFechar={onFechar} dealId={pedido.negocio} contactIdInicial={pedido.contato}
      aoCriar={(id) => avisar({ titulo: "Orçamento criado", acao: { rotulo: "Abrir", aoClicar: () => navigate(`/orcamentos?id=${id}`) } })} />
  );
}

function NovoEmail({ pedido, aberta, onFechar }: Janela<"email">) {
  const reler = useReler();
  return (
    <EmailComposeModal open={aberta} onOpenChange={mudarAberta(onFechar)} defaultTo={pedido.para}
      defaultContactId={pedido.contato ?? undefined} defaultDealId={pedido.negocio ?? undefined}
      onSent={() => { onFechar(); reler("activities", "deals", "contacts"); }} />
  );
}
