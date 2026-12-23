import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { quemChama } from "../whatsapp/quem-administra.ts";
import { type Recurso } from "../acesso.ts";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
export const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const banco = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

/** Quem chama, com a sessão da pessoa (para a RLS responder) e a do servidor. */
export async function entrar(req: Request, recurso?: Recurso) {
  const sessao = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const db = banco();
  return { sessao, db, quem: await quemChama(sessao, db, recurso) };
}
