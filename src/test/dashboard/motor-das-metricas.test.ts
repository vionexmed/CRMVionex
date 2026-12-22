/**
 * O motor das métricas: o que foi medido contra um Postgres de verdade e não
 * pode voltar. Ver o cabeçalho de 20261222120000_motor_das_metricas.sql.
 */
import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { rangeAteAgora } from "@/hooks/useSdrMetrics";
import { fraseDaPerda } from "@/components/dashboard/funil";
import { dataDoNegocio, getPeriodRange, inPeriod } from "@/components/reports/types";
import { calcularPrevisao, chanceDoNegocio } from "@/lib/previsao";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const DIR = "supabase/migrations";
const vigente = (fn: string) => {
  const marca = `FUNCTION public.${fn}(`;
  const arquivo = readdirSync(DIR).sort().reverse().find((f) => readFileSync(`${DIR}/${f}`, "utf8").includes(marca));
  const sql = readFileSync(`${DIR}/${arquivo}`, "utf8").replace(/--.*$/gm, "");
  const i = sql.indexOf(marca);
  return sql.slice(i, sql.indexOf("$$;", i));
};

describe("período correndo compara com o mesmo trecho do anterior", () => {
  const agora = new Date(2026, 11, 22, 15, 30);

  it("dezembro até dia 22 às 15h30 contra novembro até dia 22 às 15h30", () => {
    expect(rangeAteAgora("this_month", "anterior", agora)).toEqual({
      start: new Date(2026, 10, 1), end: new Date(2026, 10, 22, 15, 30),
    });
  });

  it("não passa do fim do período anterior quando ele é mais curto", () => {
    const r = rangeAteAgora("this_month", "anterior", new Date(2026, 2, 31, 10))!;
    expect(r.end).toEqual(new Date(2026, 2, 1));
  });

  it("período fechado compara com o anterior inteiro", () => {
    expect(rangeAteAgora("last_month", "anterior", agora)).toEqual({
      start: new Date(2026, 9, 1), end: new Date(2026, 10, 1),
    });
  });

  it("29 de fevereiro contra o ano anterior não vira intervalo vazio", () => {
    const r = rangeAteAgora("today", "ano_anterior", new Date(2028, 1, 29, 12))!;
    expect(r.end!.getTime()).toBeGreaterThan(r.start!.getTime());
  });
});

describe("o SQL conta o dia de Brasília", () => {
  it.each(["sdr_series", "sdr_metrics", "sdr_by_owner"])("%s não usa ::date cru sobre instante", (fn) => {
    expect(vigente(fn)).not.toMatch(/(created_at|completed_at|sent_at|_from|_to)\)?::date/);
  });

  it("a série usa a janela do card, sem arredondar", () => {
    expect(vigente("sdr_series")).toContain("v_fim_ts := coalesce(_to, now())");
  });

  it("o gráfico por pessoa soma também o que não tem responsável", () => {
    expect(vigente("sdr_by_owner")).toContain("'Sem responsável'");
  });

  it("card e lista datam a oportunidade pelo avanço, não pela criação", () => {
    for (const fn of ["sdr_metrics", "sdr_metric_leads"]) {
      expect(vigente(fn)).toContain("coalesce(d.oportunidade_em, d.created_at) >= _from");
    }
  });

  it("fechar o negócio grava o dia do fechamento", () => {
    expect(vigente("deals_marca_conclusao")).toContain("NEW.close_date := (now() AT TIME ZONE 'America/Sao_Paulo')::date");
    // Uma função só para um negócio e para o lote, e ela grava o dia no fuso de quem fecha.
    expect(readFileSync("src/lib/api/deals.ts", "utf8").match(/close_date: chaveDoDia\(new Date\(\)\)/g)).toHaveLength(1);
  });
});

describe("a frase da perda conhece as etapas que o banco devolve", () => {
  it("nenhuma etapa de sdr_funnel cai na forma neutra", () => {
    const etapas = [...vigente("sdr_funnel").matchAll(/SELECT '([^']+)'/g)].map((m) => m[1]);
    expect(etapas).toEqual(["Recebidos", "Contatados", "Em negociação", "Clientes"]);
    for (let i = 1; i < etapas.length; i++) {
      expect(fraseDaPerda({ de: etapas[i - 1], para: etapas[i], perda: 10 })).not.toContain(" entre ");
    }
  });
});

describe("relatórios", () => {
  const agora = new Date(2026, 11, 22);

  it("o mês anterior inclui o último dia inteiro", () => {
    const r = getPeriodRange("last_month", agora);
    expect(inPeriod(new Date(2026, 10, 30, 18).toISOString(), r)).toBe(true);
    expect(inPeriod(new Date(2026, 11, 1).toISOString(), r)).toBe(false);
  });

  it("data pura no dia 1º fica no próprio mês", () => {
    expect(inPeriod("2026-12-01", getPeriodRange("this_month", agora))).toBe(true);
  });

  it("negócio ganho conta no mês em que fechou", () => {
    const d = { status: "won", close_date: "2026-12-10", created_at: "2026-08-01T12:00:00Z", updated_at: "2026-12-10T12:00:00Z" };
    expect(dataDoNegocio(d)).toBe("2026-12-10");
    expect(dataDoNegocio({ ...d, status: "open" })).toBe(d.created_at);
  });
});

describe("previsão", () => {
  const etapas = new Map([["e", { win_probability: 60 }]]);

  it("usa a chance do negócio e, sem ela, a da etapa", () => {
    expect(chanceDoNegocio({ probability: 90, stage_id: "e" }, etapas)).toBe(90);
    expect(chanceDoNegocio({ probability: 0, stage_id: "e" }, etapas)).toBe(60);
    expect(chanceDoNegocio({ probability: 0, stage_id: null }, etapas)).toBe(0);
  });

  it("negócio aberto com previsão vencida conta no mês corrente do relatório", () => {
    const [mes] = calcularPrevisao([{ value: 100, probability: 90, close_date: "2026-10-05" }], { meses: 3, hoje: new Date(2026, 11, 22) });
    expect(mes.chave).toBe("2026-12");
    expect(mes.pipeline).toBe(100);
  });
});
