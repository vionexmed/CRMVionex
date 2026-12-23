import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { empresaDaPessoa } from "../_shared/acesso.ts";

const GRAPH = 'https://graph.facebook.com/v21.0';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: corsHeaders });

    const { data: profile } = await empresaDaPessoa(supabase, user.id);
    const orgId = profile?.org_id;
    if (!orgId) return new Response(JSON.stringify({ error: 'No org' }), { status: 400, headers: corsHeaders });

    // Mexe em dinheiro: só quem administra, com o token da PRÓPRIA empresa, e só em campanha
    // que está no CRM dela. O id vem do navegador e o Graph aceita qualquer um que o token veja.
    const recusar = (error: string, status: number) => new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { data: ehAdmin } = await supabase.rpc('is_org_admin', { _user_id: user.id, _org_id: orgId });
    if (ehAdmin !== true) return recusar('Só administradores alteram campanhas.', 403);
    const { data: segredo } = await supabase.from('org_secrets').select('key_value')
      .eq('org_id', orgId).eq('key_name', 'meta_access_token').maybeSingle();
    const token = segredo?.key_value;
    if (!token) return recusar('Nenhum token do Meta cadastrado para esta empresa.', 400);

    const body = await req.json();
    const { action, campaign_id, status, daily_budget, ad_account_id, name, objective } = body;

    if (action === 'update_status' || action === 'update_budget') {
      const { data: campanha } = await supabase.from('meta_campaigns').select('id')
        .eq('org_id', orgId).eq('meta_campaign_id', String(campaign_id ?? '')).limit(1).maybeSingle();
      if (!campanha) return recusar('Campanha não encontrada nesta empresa.', 404);
    }

    if (action === 'update_status') {
      const r = await fetch(`${GRAPH}/${campaign_id}?access_token=${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message);
      await supabase.from('meta_campaigns').update({ status, effective_status: status }).eq('meta_campaign_id', campaign_id).eq('org_id', orgId);
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'update_budget') {
      const r = await fetch(`${GRAPH}/${campaign_id}?access_token=${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ daily_budget: Math.round(Number(daily_budget) * 100) }),
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message);
      await supabase.from('meta_campaigns').update({ daily_budget }).eq('meta_campaign_id', campaign_id).eq('org_id', orgId);
      return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    if (action === 'create_campaign') {
      const { data: acc } = await supabase.from('meta_ad_accounts').select('meta_account_id,id').eq('id', ad_account_id).eq('org_id', orgId).maybeSingle();
      if (!acc) return new Response(JSON.stringify({ error: 'Ad account not found' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const r = await fetch(`${GRAPH}/${acc.meta_account_id}/campaigns?access_token=${token}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, objective, status: 'PAUSED',
          special_ad_categories: [],
          daily_budget: daily_budget ? Math.round(Number(daily_budget) * 100) : undefined,
        }),
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message);
      await supabase.from('meta_campaigns').insert({
        org_id: orgId, ad_account_id: acc.id, meta_campaign_id: j.id,
        name, objective, status: 'PAUSED', effective_status: 'PAUSED',
        daily_budget: daily_budget || null, raw: j,
      });
      return new Response(JSON.stringify({ success: true, campaign_id: j.id }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400, headers: corsHeaders });
  } catch (err) {
    console.error('meta-ads-mutate error', err);
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
