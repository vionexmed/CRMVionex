import { supabase } from "@/integrations/supabase/client";
import { filtrosPorPalavra } from "@/lib/api/busca";
import { buscarEmBlocos } from "@/lib/paginar";

/** Sem `body_html`: o corpo pesa centenas de KB por mensagem e é lido só quando se abre. */
const COLUNAS =
  "id, org_id, user_id, contact_id, deal_id, company_id, direction, subject, from_email, to_emails, cc_emails, status, " +
  "open_count, click_count, thread_id, message_id, is_read, snoozed_until, is_archived, is_starred, is_spam, is_trashed, " +
  "importance, synced_from, sent_at, created_at, attachments";
const TETO = 3000;

export type Email = {
  id: string;
  org_id: string;
  user_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  company_id: string | null;
  direction: string;
  subject: string | null;
  from_email: string | null;
  to_emails: string[];
  cc_emails: string[];
  status: string;
  open_count: number;
  click_count: number;
  thread_id: string | null;
  message_id: string | null;
  is_read: boolean;
  snoozed_until: string | null;
  is_archived: boolean;
  is_starred?: boolean;
  is_spam?: boolean;
  is_trashed?: boolean;
  importance?: string | null;
  /** Conta da empresa de onde o e-mail veio/saiu (separa comercial × marketing) */
  synced_from?: string | null;
  sent_at: string | null;
  created_at: string | null;
  attachments?: Array<{ filename: string; mime_type: string; size: number; attachment_id: string }>;
};

export const emailsApi = {
  /**
   * A caixa inteira, da mais nova para a mais antiga. Pela data da MENSAGEM: a primeira
   * sincronização grava tudo no mesmo minuto, e por `created_at` ela saía de trás para a frente.
   */
  list: async (orgId: string): Promise<Email[]> => {
    const linhas = await buscarEmBlocos<Email>(async (de, ate) => {
      const { data, error } = await supabase
        .from("emails").select(COLUNAS).eq("org_id", orgId).neq("status", "draft")
        .order("created_at", { ascending: false }).order("id").range(de, ate);
      return { data: data as unknown as Email[] | null, error };
    }, { teto: TETO });
    const quando = (e: Email) => e.sent_at ?? e.created_at ?? "";
    return linhas.sort((a, b) => quando(b).localeCompare(quando(a)));
  },

  /** Quem tem o termo no TEXTO da mensagem, que a lista não carrega. */
  comNoTexto: async (orgId: string, termo: string): Promise<string[]> => {
    let consulta = supabase.from("emails").select("id").eq("org_id", orgId);
    for (const filtro of filtrosPorPalavra(["body_html"], termo)) consulta = consulta.or(filtro);
    const { data, error } = await consulta.order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return (data ?? []).map((e) => e.id);
  },

  /** O texto, em lotes: ids demais numa só consulta estouram o endereço. */
  corpos: async (ids: string[]): Promise<Record<string, string>> => {
    const lotes = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => ids.slice(i * 50, (i + 1) * 50));
    const partes = await Promise.all(lotes.map((lote) => supabase.from("emails").select("id, body_html").in("id", lote).throwOnError()));
    return Object.fromEntries(partes.flatMap((p) => p.data ?? []).map((e) => [e.id, e.body_html ?? ""]));
  },

  update: async (ids: string[], patch: Partial<Pick<Email, "is_read" | "importance" | "snoozed_until">>): Promise<void> => {
    const { error } = await supabase.from("emails").update(patch).in("id", ids);
    if (error) throw error;
  },

  /** Sem permissão, o banco apaga zero linhas e não reclama: por isso a linha apagada é pedida de volta. */
  deleteById: async (id: string): Promise<void> => {
    const { data, error } = await supabase.from("emails").delete().eq("id", id).select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("Só quem recebeu o e-mail ou um administrador pode removê-lo.");
  },
};

export type EmailConnection = {
  id: string;
  org_id: string;
  user_id: string;
  provider: string;
  email_address: string;
  label?: string | null;
  purpose?: string | null;
  from_name?: string | null;
  signature_html?: string | null;
  last_synced_at?: string | null;
  is_active: boolean | null;
  connected_at: string | null;
};

export const emailConnectionsApi = {
  list: async (orgId: string): Promise<EmailConnection[]> => {
    const { data, error } = await supabase
      .from("email_connections")
      .select("*")
      .eq("org_id", orgId)
      .eq("is_active", true);
    if (error) throw error;
    return (data as unknown as EmailConnection[]) ?? [];
  },
};
