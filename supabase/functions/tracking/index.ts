import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** Eventos de um contato, em 24 horas, que ainda somam pontos. */
const PONTOS_POR_DIA = 20;

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    /*
     * Qualquer visitante chama daqui: o código da empresa está à vista no site dela, e o e-mail
     * é o que a página disser. Por isso o tamanho é limitado, e um contato ganha no máximo
     * PONTOS_POR_DIA eventos valendo ponto: sem o teto, um laço levava qualquer lead a 100.
     */
    const bruto = await req.text();
    if (bruto.length > 8_000) return new Response("too large", { status: 413, headers: corsHeaders });
    const corpo = JSON.parse(bruto);
    const texto = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
    const org_id = texto(corpo.org_id, 36);
    const visitor_id = texto(corpo.visitor_id, 200);
    const event_type = texto(corpo.event_type, 60) ?? "pageview";
    const page_url = texto(corpo.page_url, 1000);
    const page_title = texto(corpo.page_title, 300);
    const referrer = texto(corpo.referrer, 1000);
    const metadata = corpo.metadata && typeof corpo.metadata === "object" && !Array.isArray(corpo.metadata) ? corpo.metadata : {};
    if (!org_id || !/^[0-9a-f-]{36}$/i.test(org_id)) return new Response("org_id required", { status: 400, headers: corsHeaders });

    const sb = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let contactId: string | null = null;
    if (visitor_id?.includes("@")) {
      const { data: contact } = await sb.from("contacts").select("id, lead_score")
        .eq("org_id", org_id).eq("email", visitor_id).limit(1).maybeSingle();

      if (contact) {
        contactId = contact.id;
        const { count } = await sb.from("tracking_events").select("id", { count: "exact", head: true })
          .eq("org_id", org_id).eq("contact_id", contact.id)
          .gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
        if ((count ?? 0) < PONTOS_POR_DIA) {
          const points = event_type === "identify" ? 5 : event_type === "pageview" ? 1 : 10;
          await sb.from("contacts").update({ lead_score: Math.min(100, (contact.lead_score || 0) + points) }).eq("id", contact.id);
        }
      }
    }

    // Insert tracking event
    await sb.from("tracking_events").insert({
      org_id, visitor_id, event_type, page_url, page_title, referrer, metadata,
      contact_id: contactId,
    });

    return new Response("ok", { status: 200, headers: corsHeaders });
  } catch (e) {
    console.error("tracking error:", e);
    return new Response("error", { status: 500, headers: corsHeaders });
  }
});
