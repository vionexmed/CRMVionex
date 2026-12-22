import { supabase } from "@/integrations/supabase/client";
import { erroDaFuncao } from "@/lib/erro-supabase";

/**
 * Chama uma edge function e LANÇA com o motivo que ela escreveu.
 *
 * O `invoke` não lê o corpo quando o status não é 2xx: a `message` dele é sempre "Edge Function
 * returned a non-2xx status code". Combina com `useAcao`, que mostra o motivo do que foi lançado.
 */
export async function chamarFuncao<T = unknown>(nome: string, corpo?: Record<string, unknown>): Promise<T> {
  const res = await supabase.functions.invoke(nome, corpo ? { body: corpo } : undefined);
  const motivo = await erroDaFuncao(res);
  if (motivo) throw { message: motivo };
  return res.data as T;
}
