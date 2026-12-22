import { useQuery } from "@tanstack/react-query";
import type { PeriodRange } from "@/lib/periodo-do-relatorio";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { chaveDoDia } from "@/lib/formato";
import { montarMarketing, type FontesDeMarketing, type LinhaDeContato } from "@/lib/marketing";
import { buscarEmBlocos } from "@/lib/paginar";

/** Quantos eventos do site se lê para contar visitantes. Acima disso a contagem é um piso. */
const TETO_DE_EVENTOS = 50_000;

/** Cliente com forma SOLTA: as tabelas do Google Ads não estão nos tipos gerados do banco. */
type ConsultaSolta = PromiseLike<{ data: unknown[] | null; error: unknown }> & {
  eq(coluna: string, valor: string): ConsultaSolta;
  gte(coluna: string, valor: string): ConsultaSolta;
  lt(coluna: string, valor: string): ConsultaSolta;
  order(coluna: string): ConsultaSolta;
  range(de: number, ate: number): ConsultaSolta;
};
const solto = supabase as unknown as { from(tabela: string): { select(colunas: string): ConsultaSolta } };

/** A tabela não existe: a migração do Google Ads não foi aplicada nesta base. */
const tabelaInexistente = (e: unknown) => ["42P01", "PGRST205"].includes((e as { code?: string } | null)?.code ?? "");

type CampanhaDoGoogle = { id: string; google_campaign_id: string; name: string; status: string | null; channel_type: string | null };
type ResultadoDoGoogle = FontesDeMarketing["google"]["resultados"][number];

async function buscarGoogle(orgId: string, de: string, ate: string): Promise<FontesDeMarketing["google"]> {
  try {
    const [campanhas, resultados] = await Promise.all([
      buscarEmBlocos((a, b) => solto.from("google_ads_campaigns").select("id, google_campaign_id, name, status, channel_type")
        .eq("org_id", orgId).order("id").range(a, b)) as Promise<CampanhaDoGoogle[]>,
      buscarEmBlocos((a, b) => solto.from("google_ads_insights").select("campaign_id, dia, spend, impressions, clicks, conversions, conversion_value")
        .eq("org_id", orgId).gte("dia", de).lt("dia", ate).order("dia").order("campaign_id").range(a, b)) as Promise<ResultadoDoGoogle[]>,
    ]);
    return { campanhas: campanhas.map((c) => ({ id: c.id, chave: c.google_campaign_id, name: c.name, status: c.status, canal: c.channel_type })), resultados };
  } catch (e) {
    if (tabelaInexistente(e)) return { campanhas: [], resultados: [] };
    throw e;
  }
}

async function buscarMarketing(orgId: string, periodo: PeriodRange) {
  // Pontas sempre preenchidas: "todo o período" é um intervalo largo, não outra consulta.
  const inicio = periodo.start ?? new Date(2000, 0, 1);
  const fim = periodo.end ?? new Date(new Date().getFullYear() + 1, 0, 1);
  const [de, ate] = [chaveDoDia(inicio), chaveDoDia(fim)];
  const [desde, antesDe] = [inicio.toISOString(), fim.toISOString()];

  const [campanhas, resultados, contatos, abertos, ganhos, eventos, google] = await Promise.all([
    buscarEmBlocos((a, b) => supabase.from("meta_campaigns").select("id, meta_campaign_id, name, status, effective_status")
      .eq("org_id", orgId).order("id").range(a, b)),
    buscarEmBlocos((a, b) => supabase.from("meta_insights").select("campaign_id, date_start, spend, impressions, clicks, conversions")
      .eq("org_id", orgId).eq("level", "campaign").gte("date_start", de).lt("date_start", ate).order("date_start").order("id").range(a, b)),
    buscarEmBlocos<LinhaDeContato>((a, b) => supabase.from("contacts").select("created_at, lead_score, metadata")
      .eq("org_id", orgId).gte("created_at", desde).lt("created_at", antesDe).order("created_at").order("id").range(a, b)),
    supabase.from("deals").select("id", { count: "exact", head: true })
      .eq("org_id", orgId).gte("created_at", desde).lt("created_at", antesDe).throwOnError(),
    // Pelo dia do FECHAMENTO, como no painel: `updated_at` anda a cada correção de cadastro.
    supabase.from("deals").select("id", { count: "exact", head: true })
      .eq("org_id", orgId).eq("status", "won").gte("close_date", de).lt("close_date", ate).throwOnError(),
    buscarEmBlocos((a, b) => supabase.from("tracking_events").select("visitor_id")
      .eq("org_id", orgId).gte("created_at", desde).lt("created_at", antesDe).order("created_at", { ascending: false }).order("id").range(a, b),
      { teto: TETO_DE_EVENTOS }),
    buscarGoogle(orgId, de, ate),
  ]);

  return montarMarketing({
    meta: {
      campanhas: campanhas.map((c) => ({ id: c.id, chave: c.id, name: c.name || c.meta_campaign_id, status: c.effective_status ?? c.status })),
      resultados: resultados.map((r) => ({ ...r, dia: r.date_start })),
    },
    google,
    contatos,
    // Pessoas, e não eventos: quem abre dez páginas é um visitante.
    visitantes: new Set(eventos.map((e) => e.visitor_id).filter(Boolean)).size,
    negociosAbertos: abertos.count ?? 0,
    negociosGanhos: ganhos.count ?? 0,
  }, periodo);
}

/** O relatório de marketing do período. Qualquer consulta que falhe derruba o conjunto: zero é uma afirmação. */
export function useMarketingData(periodo: PeriodRange) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["marketing", orgId, periodo.start && chaveDoDia(periodo.start), periodo.end && chaveDoDia(periodo.end)],
    queryFn: () => buscarMarketing(orgId!, periodo),
    enabled: !!orgId,
    staleTime: 60_000,
  });
}
