import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { caixasDaPessoa, obterAccessToken } from "../_shared/gmail-token.ts";
import { empresaDaPessoa } from "../_shared/acesso.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: cl } = await supabase.auth.getClaims(token);
    if (!cl?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = cl.claims.sub;

    const { message_id, attachment_id, mime_type } = await req.json();
    if (!message_id || !attachment_id) {
      return new Response(JSON.stringify({ error: "message_id and attachment_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: prof } = await empresaDaPessoa(supabaseAdmin, userId);
    const orgId = prof?.org_id;
    if (!orgId) {
      return new Response(JSON.stringify({ error: "No organization" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Com o cliente DA PESSOA, e não com o do servidor: é a RLS que diz se ela pode ver
    // esta mensagem. Lido por cima dela, bastava o id para baixar o anexo de um colega.
    const { data: mensagem } = await supabase
      .from("emails")
      .select("synced_from, user_id")
      .eq("org_id", orgId)
      .eq("message_id", message_id)
      .limit(1)
      .maybeSingle();
    if (!mensagem) {
      return new Response(JSON.stringify({ error: "not_found", message: "Mensagem não encontrada." }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // O anexo mora na caixa que sincronizou a mensagem. Mensagem antiga não diz qual é:
    // aí vale só a caixa de quem pediu ou a da empresa, nunca a primeira que aparecer.
    const caixa = mensagem.synced_from
      ?? (mensagem.user_id === null || mensagem.user_id === userId
        ? (await caixasDaPessoa(supabaseAdmin, orgId, userId))[0]
        : null);
    const tk = await obterAccessToken(supabaseAdmin, orgId, caixa);
    if (!tk.ok) {
      return new Response(JSON.stringify({ error: "gmail_not_connected", reason: tk.motivo, message: tk.erro }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const r = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(message_id)}/attachments/${encodeURIComponent(attachment_id)}`,
      { headers: { Authorization: `Bearer ${tk.accessToken}` } },
    );
    const data = await r.json();
    if (!r.ok) {
      return new Response(JSON.stringify({ error: "gmail_fetch_failed", details: data }), {
        status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // base64url -> base64
    const b64url = (data.data || "") as string;
    const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/");
    const dataUrl = `data:${mime_type || "application/octet-stream"};base64,${b64}`;

    return new Response(JSON.stringify({ ok: true, data_url: dataUrl, size: data.size }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("gmail-attachment error:", err);
    return new Response(JSON.stringify({ error: "internal_error", message: (err as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
