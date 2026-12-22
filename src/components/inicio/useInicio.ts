/**
 * O que a tela Início pergunta ao banco: o que está esperando alguém agir AGORA.
 *
 * Uma consulta por assunto, e não um Promise.all: uma falha (permissão, rede) apaga só o seu
 * bloco, e os outros continuam dizendo a verdade. As chaves moram sob os prefixos que as
 * telas já invalidam ao gravar (`activities`, `orcamentos`, `sdr-metrics`), então concluir ou
 * responder algo em qualquer lugar atualiza o Início.
 *
 * `dono` nulo é a empresa toda. Com alguém, entra também o que não é de ninguém: registro sem
 * responsável some de todas as listas se cada um só olhar o seu.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { montarConversas } from "@/components/atendimento/conversas";
import { useAuth } from "@/contexts/AuthContext";
import { orcamentosKeys } from "@/hooks/queries/useOrcamentos";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Activity } from "@/lib/api/activities";
import { atendimentoApi } from "@/lib/api/atendimento";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { nomeDoContato } from "@/lib/contato-formato";
import { chaveDoDia } from "@/lib/formato";
import { buscarEmBlocos } from "@/lib/paginar";

const DIA = 86_400_000;
/** Conversa parada há mais que isso já esfriou: é assunto do funil, não da fila do dia. */
const DIAS_DE_CONVERSA = 14;
/** O mesmo corte de "Parados há 14+ dias" do Pipeline. */
export const DIAS_PARADO = 14;
/** Até quando um contato novo sem atendimento é novidade. */
const DIAS_DE_NOVIDADE = 30;
/** Enviado há tantos dias e nunca aberto: vale perguntar se chegou. */
const DIAS_SEM_ABRIR = 3;

const ha = (dias: number) => new Date(Date.now() - dias * DIA).toISOString();
const deQuem = (dono: string | null) => `owner_id.eq.${dono},owner_id.is.null`;
/** À meia-noite de hoje mais `dias`, no fuso de quem usa. */
function meiaNoite(dias: number): string {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias).toISOString();
}

export function useEsperandoResposta(dono: string | null) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  return useQuery({
    queryKey: ["atendimento", orgId ?? "", "inicio"],
    enabled: !!orgId,
    refetchInterval: 60_000,
    refetchOnMount: "always",
    queryFn: async () => {
      const desde = ha(DIAS_DE_CONVERSA);
      const [mensagens, emails] = await Promise.all([
        atendimentoApi.listarMensagens(orgId!, desde), atendimentoApi.listarEmails(orgId!, user?.id ?? null, desde),
      ]);
      const todas = [...mensagens, ...emails];
      const contatos = await atendimentoApi.listarContatos(todas.map((m) => m.contact_id).filter((id): id is string => !!id));
      return montarConversas(todas, Object.fromEntries(contatos.map((c) => [c.id, c]))).filter((c) => c.aguardando);
    },
    select: (conversas) => (dono ? conversas.filter((c) => !c.contato?.owner_id || c.contato.owner_id === dono) : conversas),
  });
}

type Pessoa = { first_name: string | null; last_name: string | null } | null;
export type AtividadeDoDia = Activity & { contact: Pessoa; deal: { title: string } | null; company: { name: string } | null };

const ATIVIDADE_COM_NOMES = `*,
  contact:contacts!activities_contact_id_fkey(first_name, last_name),
  deal:deals!activities_deal_id_fkey(title),
  company:companies!activities_company_id_fkey(name)`;

/**
 * Atividades abertas com prazo. `atrasadas` segue a tela de Atividades: prazo já vencido,
 * mesmo que hoje mais cedo. A mais recente vem primeiro: uma de seis meses atrás no topo
 * esconderia a de ontem, que ainda dá para salvar.
 */
export function useAtividadesDoDia(quais: "atrasadas" | "hoje" | "proximas", dono: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["activities", orgId ?? "", "inicio", quais, dono],
    enabled: !!orgId,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<AtividadeDoDia[]> => {
      const base = supabase.from("activities").select(ATIVIDADE_COM_NOMES).eq("org_id", orgId!).is("completed_at", null);
      const minhas = dono ? base.eq("user_id", dono) : base;
      const agora = new Date().toISOString();
      const { data, error } = await (
        quais === "atrasadas" ? minhas.lt("due_date", agora).order("due_date", { ascending: false }).limit(100)
        : quais === "hoje" ? minhas.gte("due_date", agora).lt("due_date", meiaNoite(1)).order("due_date").limit(50)
        : minhas.gte("due_date", meiaNoite(1)).lt("due_date", meiaNoite(8)).order("due_date").limit(6)
      );
      if (error) throw error;
      return (data ?? []) as unknown as AtividadeDoDia[];
    },
    // A concluída some na hora: a gravação muda o cache antes de o banco responder.
    select: (lista) => lista.filter((a) => !a.completed_at),
  });
}

export type OrcamentoSemRetorno = OrcamentoComRelacoes & { motivo: "vence" | "visto" | "nao-aberto" };

/** Enviados que pedem um toque: vence até amanhã, o cliente viu e não respondeu, ou nem abriu. */
export function useOrcamentosSemRetorno(dono: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...orcamentosKeys.all, orgId ?? "", "inicio", dono],
    enabled: !!orgId,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<OrcamentoSemRetorno[]> => {
      const base = supabase.from("orcamentos")
        .select("*, contact:contacts!orcamentos_contact_id_fkey(*), company:companies!orcamentos_company_id_fkey(*), itens:orcamento_itens(*)")
        .eq("org_id", orgId!).eq("status", "enviado")
        // A validade cobre o dia inteiro: vence hoje ainda vale.
        .or(`valido_ate.is.null,valido_ate.gte.${chaveDoDia(new Date())}`);
      const { data, error } = await (dono ? base.or(deQuem(dono)) : base).order("enviado_em", { ascending: false, nullsFirst: false }).limit(100);
      if (error) throw error;
      const amanha = chaveDoDia(new Date(Date.now() + DIA));
      const peso = { vence: 0, visto: 1, "nao-aberto": 2 };
      return ((data ?? []) as unknown as OrcamentoComRelacoes[]).flatMap((o): OrcamentoSemRetorno[] => {
        if (o.valido_ate && o.valido_ate <= amanha) return [{ ...o, motivo: "vence" }];
        if (o.visto_em) return [{ ...o, motivo: "visto" }];
        return o.enviado_em && o.enviado_em < ha(DIAS_SEM_ABRIR) ? [{ ...o, motivo: "nao-aberto" }] : [];
      }).sort((a, b) => peso[a.motivo] - peso[b.motivo]);
    },
  });
}

export type ContatoNovo = { id: string; nome: string; desde: string; empresa: string | null };

/**
 * Quem chegou e ninguém procurou: sem atividade, sem e-mail e sem WhatsApp enviado, o mesmo
 * critério de `aguardando_humano` em sdr_metrics. Importado de planilha fica fora, como no
 * sininho: não é gente que acabou de chegar.
 */
export function useContatosNovos(dono: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["sdr-metrics", orgId ?? "", "inicio", "novos", dono],
    enabled: !!orgId,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ContatoNovo[]> => {
      const base = supabase.from("contacts")
        .select("id, first_name, last_name, created_at, company:companies!contacts_company_id_fkey(name)")
        .eq("org_id", orgId!).in("lifecycle_stage", ["lead", "contacted"])
        .gt("created_at", ha(DIAS_DE_NOVIDADE)).is("metadata->>importado_em", null);
      const { data, error } = await (dono ? base.or(deQuem(dono)) : base).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const ids = (data ?? []).map((c) => c.id);
      if (ids.length === 0) return [];
      const toques = await Promise.all([
        supabase.from("activities").select("contact_id").in("contact_id", ids),
        supabase.from("emails").select("contact_id").eq("direction", "outbound").eq("status", "sent").in("contact_id", ids),
        supabase.from("whatsapp_messages").select("contact_id").eq("direction", "outbound").in("status", ["sent", "delivered", "read"]).in("contact_id", ids),
      ]);
      for (const t of toques) if (t.error) throw t.error;
      const tocados = new Set(toques.flatMap((t) => (t.data ?? []).map((l) => l.contact_id)));
      return (data ?? []).filter((c) => !tocados.has(c.id) && c.created_at).map((c) => ({
        id: c.id, nome: nomeDoContato(c.first_name, c.last_name), desde: c.created_at!, empresa: c.company?.name ?? null,
      }));
    },
  });
}

/** Abertos que não avançam de etapa há 14 dias ou mais, do maior valor para o menor. */
export function useNegociosParados(dono: string | null) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["sdr-metrics", orgId ?? "", "inicio", "parados", dono],
    enabled: !!orgId,
    refetchOnMount: "always",
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const base = supabase.from("deals")
        .select("id, title, value, currency, etapa_desde, stage:pipeline_stages!deals_stage_id_fkey(name), contact:contacts!deals_contact_id_fkey(first_name, last_name), company:companies!deals_company_id_fkey(name)", { count: "exact" })
        .eq("org_id", orgId!).eq("status", "open").lt("etapa_desde", ha(DIAS_PARADO))
        .order("value", { ascending: false, nullsFirst: false }).limit(5);
      const { data, count, error } = await (dono ? base.or(deQuem(dono)) : base);
      if (error) throw error;
      return { lista: data ?? [], total: count ?? data?.length ?? 0 };
    },
  });
}

/** Vendido no mês e em aberto, da empresa toda. O mesmo critério da faixa do Pipeline. */
export function useVendasDoMes() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["sdr-metrics", orgId ?? "", "inicio", "mes"],
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => {
      const mes = chaveDoDia(new Date()).slice(0, 7);
      const [ganhos, abertos] = await Promise.all([
        buscarEmBlocos((de, ate) => supabase.from("deals").select("value, close_date").eq("org_id", orgId!).eq("status", "won").gte("close_date", `${mes}-01`).order("id").range(de, ate)),
        buscarEmBlocos((de, ate) => supabase.from("deals").select("value").eq("org_id", orgId!).eq("status", "open").order("id").range(de, ate)),
      ]);
      const somar = (l: { value: number | null }[]) => ({ total: l.reduce((s, d) => s + (Number(d.value) || 0), 0), quantidade: l.length });
      return { ganhos: somar(ganhos.filter((d) => d.close_date?.startsWith(mes))), abertos: somar(abertos) };
    },
  });
}

export type Preparo = Record<"contatos" | "negocios" | "whatsapp" | "email" | "equipe", boolean>;

/** O que já foi feito de cada primeiro passo, contado do que existe no banco. */
export function usePreparo(ligado: boolean) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["sdr-metrics", orgId ?? "", "inicio", "preparo"],
    enabled: !!orgId && ligado,
    refetchOnMount: "always",
    queryFn: async (): Promise<Preparo> => {
      const existe = async (tabela: "contacts" | "deals" | "email_connections" | "profiles", minimo = 1) => {
        const base = supabase.from(tabela).select("id", { count: "exact", head: true }).eq("org_id", orgId!);
        const { count, error } = await base;
        if (error) throw error;
        return (count ?? 0) >= minimo;
      };
      const [contatos, negocios, email, equipe, canais] = await Promise.all([
        existe("contacts"), existe("deals"), existe("email_connections"), existe("profiles", 2), atendimentoApi.canaisConectados(orgId!),
      ]);
      return { contatos, negocios, email, equipe, whatsapp: canais.whatsapp };
    },
  });
}
