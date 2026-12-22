// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { chaveDoDia, formatarData, formatarDataCurta, formatarPercentual, formatarTamanho, lerData } from "@/lib/formato";
import { formatValue } from "@/components/dashboard/formato-da-metrica";
import { atrasadoOuAtrasada } from "@/components/atividades/prazo";

const TZ = process.env.TZ;
beforeAll(() => { process.env.TZ = "America/Sao_Paulo"; });
afterAll(() => { process.env.TZ = TZ; });

describe("coluna DATE não perde um dia no Brasil", () => {
  it("lê AAAA-MM-DD no fuso de quem olha", () => {
    expect(lerData("2026-09-01").getDate()).toBe(1);
    expect(chaveDoDia("2026-09-01")).toBe("2026-09-01");
    expect(formatarData("2026-09-01")).toBe("01/09/2026");
    expect(formatarDataCurta("2026-09-01")).toMatch(/^1 de set|^1 set/);
  });
  it("instante com hora continua sendo instante", () => {
    // 22h de 31/08 no Brasil: em UTC já é dia 1º.
    expect(chaveDoDia("2026-09-01T01:00:00Z")).toBe("2026-08-31");
  });
});

describe("número em português", () => {
  it("percentual com vírgula", () => {
    expect(formatarPercentual(41.5)).toBe("41,5%");
    expect(formatarPercentual(37)).toBe("37%");
    expect(formatValue(41.5, "percent")).toBe("41,5%");
  });
  it("tamanho de arquivo", () => {
    expect(formatarTamanho(0)).toBe("");
    expect(formatarTamanho(340)).toBe("340 B");
    expect(formatarTamanho(12_700)).toBe("12,4 KB");
  });
});

describe("atrasado concorda com o nome", () => {
  it.each([["Ligação", "atrasada"], ["Reunião", "atrasada"], ["Tarefa", "atrasada"], ["Demonstração", "atrasada"], ["Visita à clínica", "atrasada"],
    ["E-mail", "atrasado"], ["Orçamento", "atrasado"], ["WhatsApp", "atrasado"], ["Retorno", "atrasado"]])("%s %s", (nome, certo) => {
    expect(atrasadoOuAtrasada(nome)).toBe(certo);
  });
});
