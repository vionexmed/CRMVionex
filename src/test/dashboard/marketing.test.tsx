// @vitest-environment jsdom
/** O relatório de Marketing: as contas, e a falha que não pode virar zero. */
import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { canalDoContato, medidas, montarMarketing, situacaoDaCampanha, TOTAIS_ZERADOS, type FontesDeMarketing } from "@/lib/marketing";
import { useMarketingData } from "@/hooks/useMarketingData";

const banco = vi.hoisted(() => ({ falhas: {} as Record<string, { code?: string; message: string }> }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org-test" }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (tabela: string) => {
  const consulta: Record<string, unknown> = {};
  let lancar = false;
  for (const m of ["select", "eq", "gte", "lt", "order", "range"]) consulta[m] = () => consulta;
  consulta.throwOnError = () => { lancar = true; return consulta; };
  consulta.then = (ok: (v: unknown) => unknown, erro: (e: unknown) => unknown) => {
    const error = banco.falhas[tabela] ?? null;
    return (error && lancar ? Promise.reject(error) : Promise.resolve({ data: error ? null : [], count: 0, error })).then(ok, erro);
  };
  return consulta;
} } }));

const PERIODO = { start: new Date(2026, 11, 1), end: new Date(2027, 0, 1) };
const fontes = (p: Partial<FontesDeMarketing> = {}): FontesDeMarketing => ({
  meta: { campanhas: [], resultados: [] }, google: { campanhas: [], resultados: [] }, contatos: [], visitantes: 0, negociosAbertos: 0, negociosGanhos: 0, ...p,
});
const resultado = (campaign_id: string, dia: string, spend: number, conversions: number) => ({ campaign_id, dia, spend, impressions: 1000, clicks: 20, conversions });

describe("contas", () => {
  it("sem base não há taxa: custo por lead sem lead é nada, e não R$ 0", () => {
    expect(medidas(TOTAIS_ZERADOS)).toEqual({ custoPorLead: null, ctr: null, custoPorClique: null, custoPorMil: null, retorno: null });
    expect(medidas({ investido: 200, impressoes: 4000, cliques: 40, leads: 8, receita: 0 })).toMatchObject({ custoPorLead: 25, ctr: 1, retorno: null });
  });

  it("soma os dias por campanha, e campanha parada sem gasto não entra", () => {
    const campanha = (id: string, status: string) => ({ id, chave: id, name: `Campanha ${id}`, status });
    const m = montarMarketing(fontes({
      meta: {
        campanhas: [campanha("a", "ACTIVE"), campanha("b", "PAUSED"), campanha("c", "ARCHIVED")],
        resultados: [resultado("a", "2026-12-02", 50, 2), resultado("a", "2026-12-03", 70, 1), resultado("b", "2026-12-02", 10, 0)],
      },
    }), PERIODO, new Date(2026, 11, 22));
    expect(m.campanhas.map((c) => [c.nome, c.investido, c.leads, c.situacao])).toEqual([["Campanha a", 120, 3, "ativa"], ["Campanha b", 10, 0, "pausada"]]);
    expect(m.investido.meta.reduce((a, b) => a + b, 0)).toBe(130);
    expect(m.temGoogle).toBe(false);
  });

  it("sem rastreamento no site, o funil começa nos leads em vez de dizer zero visitante", () => {
    expect(montarMarketing(fontes(), PERIODO).funil[0].nome).toBe("Leads");
    expect(montarMarketing(fontes({ visitantes: 9 }), PERIODO).funil[0]).toEqual({ nome: "Visitantes do site", valor: 9 });
  });
});

describe("de onde o contato veio", () => {
  it.each([
    [{ source: "Instagram Direct" }, "Instagram"],
    [{ source: "whatsapp" }, "WhatsApp"],
    [{ utm_source: "facebook", utm_medium: "cpc" }, "Meta Ads"],
    [{ utm_source: "instagram", utm_medium: "social" }, "Site e formulários"],
    [{ utm_source: "google", utm_medium: "cpc" }, "Google Ads"],
    [{ source: "Leads Congresso", importado_em: "2026-10-01" }, "Importação de planilha"],
    [{ source: "Indicação" }, "Indicação"],
    [null, "Cadastro manual"],
  ])("%j → %s", (metadata, canal) => {
    expect(canalDoContato(metadata)).toBe(canal);
  });

  it("a situação da campanha vale para os nomes do Meta e do Google", () => {
    expect(["ACTIVE", "ENABLED", "CAMPAIGN_PAUSED", "REMOVED", "DISAPPROVED", "IN_PROCESS", null].map(situacaoDaCampanha))
      .toEqual(["ativa", "ativa", "pausada", "encerrada", "problema", "analise", "pausada"]);
  });
});

describe("falha não vira zero", () => {
  const abrir = () => renderHook(() => useMarketingData(PERIODO), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
    ),
  });
  beforeEach(() => { banco.falhas = {}; });

  it.each(["meta_insights", "deals", "contacts"])("%s fora do ar derruba o relatório, e tentar de novo recupera", async (tabela) => {
    banco.falhas[tabela] = { message: "Consulta indisponível" };
    const { result } = abrir();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.data).toBeUndefined();
    banco.falhas = {};
    await result.current.refetch();
    await waitFor(() => expect(result.current.data?.totalDeLeads).toBe(0));
  });

  it("tabela do Google que não existe é integração ausente; permissão negada é falha", async () => {
    banco.falhas.google_ads_campaigns = { code: "42P01", message: "relation missing" };
    const { result } = abrir();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.temGoogle).toBe(false);
    banco.falhas.google_ads_campaigns = { code: "42501", message: "permission denied" };
    await result.current.refetch();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
