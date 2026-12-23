/**
 * A porta do orçamento por link. O que ela faz está em `_shared/orcamento/atender.ts`.
 *
 * A PÁGINA É SERVIDA PELO APP, não por esta função: o runtime das Edge Functions troca `text/html`
 * por `text/plain` + `nosniff`, e o HTML apareceria como código-fonte. JSON passa.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { fireWebhooks } from "../_shared/fire-webhooks.ts";
import { atenderOrcamento } from "../_shared/orcamento/atender.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { status, corpo } = await atenderOrcamento(req, admin, (org, evento, dados) => fireWebhooks(admin, org, evento, dados));
    return json(corpo, status);
  } catch (e) {
    // O texto do erro fala do banco: fica no log, e não na página de um desconhecido.
    console.error("orcamento-publico", e);
    return json({ error: "Não foi possível abrir o orçamento agora. Tente de novo em instantes." }, 500);
  }
});
