import type { EstadoDaAcao, MensagemDoAgente, QuemAltera, Tela } from "../../../supabase/functions/_shared/agente/texto";
import { supabase } from "@/integrations/supabase/client";
import type { ItemNovo } from "./orcamentos";
import type { ActivityInsert } from "./activities";

export type { Acao, EstadoDaAcao, MensagemDoAgente, QuemAltera, Registro, Tela } from "../../../supabase/functions/_shared/agente/texto";
export type ConversaDoAgente = { id: string; titulo: string; atualizada_em: string };
export type Evento = { tipo: "passo"; texto: string } | { tipo: "texto"; texto: string } | { tipo: "apaga" };
type Linha = Evento | { tipo: "fim"; mensagem: MensagemDoAgente } | { tipo: "erro"; erro: string };

const SEM_RESPOSTA = "O agente não conseguiu responder. Tente de novo.";
const CONVERSAS_NA_LISTA = 100;

export const agenteApi = {
  conversas: async (orgId: string): Promise<ConversaDoAgente[]> => {
    const { data, error } = await supabase.from("agente_conversas").select("id, titulo, atualizada_em")
      .eq("org_id", orgId).order("atualizada_em", { ascending: false }).limit(CONVERSAS_NA_LISTA);
    if (error) throw error;
    return data;
  },

  mensagens: async (conversa: string): Promise<MensagemDoAgente[]> => {
    const { data, error } = await supabase.from("agente_mensagens").select("id, quem, texto, acao, acao_estado, created_at")
      .eq("conversa_id", conversa).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return (data as unknown as MensagemDoAgente[]).reverse();
  },

  excluir: async (conversa: string) => {
    const { error } = await supabase.from("agente_conversas").delete().eq("id", conversa);
    if (error) throw error;
  },

  /** Verdadeiro só para quem virou o estado: dois cliques, ou duas abas, não fazem duas vezes. */
  decidir: async (mensagem: string, estado: EstadoDaAcao): Promise<boolean> => {
    const { data, error } = await supabase.rpc("decidir_acao_do_agente", { _mensagem: mensagem, _estado: estado });
    if (error) throw error;
    return data === true;
  },

  quemAltera: async (orgId: string): Promise<QuemAltera> => {
    const { data, error } = await supabase.from("ia_da_empresa").select("agente_altera").eq("org_id", orgId).maybeSingle();
    if (error) throw error;
    return (data?.agente_altera as QuemAltera | undefined) ?? "todos";
  },
  definirQuemAltera: async (quem: QuemAltera) => {
    const { error } = await supabase.rpc("definir_quem_altera_pelo_agente", { _quem: quem });
    if (error) throw error;
  },

  /** Numa instrução só: ou todas entram, ou nenhuma, e tentar de novo não repete as que já tinham ido. */
  criarTarefas: async (tarefas: ActivityInsert[]): Promise<string[]> => {
    const { data, error } = await supabase.from("activities").insert(tarefas).select("id");
    if (error) throw error;
    return data.map((t) => t.id);
  },
  apagarTarefas: async (ids: string[]) => {
    const { error } = await supabase.from("activities").delete().in("id", ids);
    if (error) throw error;
  },
  etapasDosNegocios: async (ids: string[]): Promise<{ id: string; stage_id: string | null }[]> => {
    const { data, error } = await supabase.from("deals").select("id, stage_id").in("id", ids);
    if (error) throw error;
    return data;
  },
};
export type ItemDoOrcamento = ItemNovo;

/**
 * Pergunta ao agente e vai contando o que chega: o que ele está consultando e a resposta sendo escrita.
 * Devolve a mensagem como ficou gravada. O `invoke` do Supabase espera a resposta inteira, por isso o `fetch`.
 */
export async function perguntarAoAgente(p: { conversa: string; pergunta: string; tela: Tela | null }, aoChegar: (e: Evento) => void): Promise<MensagemDoAgente> {
  const { data } = await supabase.auth.getSession();
  const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/agente`, {
    method: "POST", body: JSON.stringify(p),
    headers: { "Content-Type": "application/json", apikey: chave, Authorization: `Bearer ${data.session?.access_token ?? chave}` },
  });
  if (!r.ok || !r.body) {
    const corpo = (await r.json().catch((): null => null)) as { error?: unknown } | null;
    throw { message: typeof corpo?.error === "string" ? corpo.error : SEM_RESPOSTA };
  }
  const leitor = r.body.getReader(), letras = new TextDecoder();
  let resto = "";
  for (;;) {
    const { done, value } = await leitor.read();
    resto += letras.decode(value, { stream: !done });
    const linhas = resto.split("\n");
    resto = done ? "" : linhas.pop() ?? "";
    for (const linha of linhas) {
      if (!linha.trim()) continue;
      const e = JSON.parse(linha) as Linha;
      if (e.tipo === "fim") return e.mensagem;
      if (e.tipo === "erro") throw { message: e.erro };
      aoChegar(e);
    }
    // A conexão caiu no meio. A resposta pode ter sido gravada: quem chama relê a conversa.
    if (done) throw { message: SEM_RESPOSTA };
  }
}
