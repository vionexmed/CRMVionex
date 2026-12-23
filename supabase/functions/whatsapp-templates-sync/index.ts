/**
 * Traz da Meta os modelos aprovados e confere se o número responde.
 *
 * Usa a conta e o token DA EMPRESA. O token do ambiente só vale para quem ainda está na
 * configuração antiga (`whatsapp_config`) e some junto com ela.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { carregarCredencial, quemChama } from "../_shared/whatsapp/index.ts";

const GRAPH = "https://graph.facebook.com/v21.0";

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const motivoDaMeta = (corpo: unknown, status: number) =>
  (corpo as { error?: { message?: string } } | null)?.error?.message ?? `HTTP ${status}`;

type Modelo = { name: string; language: string; category?: string; status?: string; components?: unknown[] };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ ok: false, error: "Não autenticado" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const quem = await quemChama(userClient, admin, "whatsapp");
    if (!quem.ok) return json({ ok: false, error: quem.erro }, quem.status);
    const { orgId } = quem;

    // ---------- de qual conta ----------
    let token: string;
    let wabaId: string;
    let numero: { tabela: "whatsapp_connections" | "whatsapp_config"; id: string; phone_number_id: string } | null = null;

    const credencial = await carregarCredencial(admin, orgId);
    if (credencial.ok) {
      if (credencial.provider !== "meta") {
        return json({ ok: false, error: "O WhatsApp por QR code não usa modelos: a mensagem é livre." }, 400);
      }
      token = credencial.cred.token;
      wabaId = credencial.cred.wabaId ?? "";
      const { data } = await admin.from("whatsapp_connections").select("id, phone_number_id")
        .eq("org_id", orgId).eq("scope_type", "org").eq("is_active", true).maybeSingle();
      if (data) numero = { tabela: "whatsapp_connections", id: data.id, phone_number_id: data.phone_number_id };
    } else {
      // LEGADO: some com `whatsapp_config`.
      const { data: cfg } = await admin.from("whatsapp_config")
        .select("id, phone_number_id, waba_id").eq("org_id", orgId).eq("is_active", true).maybeSingle();
      if (!cfg) return json({ ok: false, error: "O WhatsApp da empresa ainda não está conectado." }, 400);
      const doAmbiente = Deno.env.get("META_WHATSAPP_TOKEN") || Deno.env.get("META_ACCESS_TOKEN");
      if (!doAmbiente) return json({ ok: false, error: "Cadastre o token da empresa em Configurações › Integrações." }, 400);
      token = doAmbiente;
      wabaId = cfg.waba_id;
      numero = { tabela: "whatsapp_config", id: cfg.id, phone_number_id: cfg.phone_number_id };
    }
    const cabecalhos = { Authorization: `Bearer ${token}` };

    // ---------- o número responde? ----------
    let telefone: { display_phone_number?: string; verified_name?: string; quality_rating?: string } | null = null;
    if (numero) {
      const r = await fetch(`${GRAPH}/${numero.phone_number_id}?fields=display_phone_number,verified_name,quality_rating`, { headers: cabecalhos });
      const corpo = await r.json().catch(() => null);
      if (!r.ok) return json({ ok: false, error: motivoDaMeta(corpo, r.status) }, 400);
      telefone = corpo;
      await admin.from(numero.tabela).update({
        display_phone_number: telefone?.display_phone_number,
        verified_name: telefone?.verified_name,
      }).eq("id", numero.id);
    }

    // ---------- modelos ----------
    const r = await fetch(`${GRAPH}/${wabaId}/message_templates?limit=200`, { headers: cabecalhos });
    const corpo = await r.json().catch(() => null);
    // Dizia "tudo certo, 0 modelos" quando a Meta recusava a lista por falta de permissão.
    if (!r.ok) return json({ ok: false, error: motivoDaMeta(corpo, r.status) }, 400);

    const modelos = ((corpo as { data?: Modelo[] } | null)?.data ?? []).map((t) => ({
      org_id: orgId,
      name: t.name,
      language: t.language,
      category: t.category,
      status: t.status,
      components: t.components || [],
      synced_at: new Date().toISOString(),
    }));
    if (modelos.length > 0) {
      const { error } = await admin.from("whatsapp_templates").upsert(modelos, { onConflict: "org_id,name,language" });
      if (error) throw error;
    }

    return json({ ok: true, phone: telefone, templates_synced: modelos.length });
  } catch (e) {
    console.error("whatsapp-templates-sync", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
