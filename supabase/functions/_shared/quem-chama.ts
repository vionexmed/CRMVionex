/**
 * Quem está chamando a função.
 *
 * A plataforma só confere que o JWT é VÁLIDO, e a chave pública do site é um JWT válido: sem
 * uma destas duas conferências, qualquer visitante chama a função.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const daRequisicao = (req: Request) => (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();

/** O agendador do banco e as outras funções. */
export function ehOServidor(req: Request): boolean {
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return !!chave && daRequisicao(req) === chave;
}

/** A pessoa que entrou no CRM, ou `null`. */
export async function pessoaQueChama(req: Request): Promise<string | null> {
  const token = daRequisicao(req);
  if (!token) return null;
  const cliente = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data } = await cliente.auth.getUser(token);
  return data.user?.id ?? null;
}
