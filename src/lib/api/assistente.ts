import type { Ajuda, Jeito } from "../../../supabase/functions/_shared/assistente/pedido";
import type { CanalAtendimento } from "./atendimento";
import { chamarFuncao } from "./funcoes";
import { supabase } from "@/integrations/supabase/client";

export type { Ajuda, Jeito };

/** Lê a conversa e devolve uma resposta para a pessoa revisar. Não envia nada. */
export const pedirAjuda = (p: { canal: CanalAtendimento; contato: string | null; mensagens: string[]; jeito: Jeito; rascunho: string }) =>
  chamarFuncao<Ajuda>("assistente", p);

/** A IA está no plano da empresa? Quem decide de verdade é o servidor; isto só esconde o botão. */
export async function iaLigada(orgId: string): Promise<boolean> {
  const { data, error } = await supabase.from("ia_da_empresa").select("ligada").eq("org_id", orgId).maybeSingle();
  // Site publicado antes do banco: sem a tabela, ninguém tem.
  if (error && !["42P01", "PGRST205"].includes(error.code)) throw error;
  return data?.ligada === true;
}
