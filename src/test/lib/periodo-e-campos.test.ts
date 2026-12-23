/** O período dos relatórios, o eixo dos gráficos e os campos personalizados. */
import { describe, expect, it } from "vitest";
import { eixoDosDados, eixoDoTempo, getPeriodRange, inPeriod, PERIODOS, rotuloDoIntervalo } from "@/lib/periodo-do-relatorio";
import { codigoDoCampo, codigoReservado, obrigatorioFaltando, opcoesDoCampo, textoDoCampo, valoresDe, type CampoExtra } from "@/lib/campos-extras";
import { tetoDoEixo } from "@/components/dashboard/svg/eixo";

const AGORA = new Date(2026, 11, 22, 15);

describe("período", () => {
  it("o último dia entra inteiro, e o seguinte não", () => {
    const r = getPeriodRange("last_month", AGORA);
    expect(inPeriod(new Date(2026, 10, 30, 23, 59).toISOString(), r)).toBe(true);
    expect(inPeriod(new Date(2026, 11, 1).toISOString(), r)).toBe(false);
    expect(inPeriod("2026-11-30", r)).toBe(true);
  });

  it("7 dias são sete, contando hoje", () => {
    expect(eixoDoTempo(getPeriodRange("7d", AGORA) as { start: Date; end: Date }, AGORA).rotulos).toEqual(["16 dez", "17 dez", "18 dez", "19 dez", "20 dez", "21 dez", "22 dez"]);
  });

  it("datas livres entram as duas; faltando uma, não há recorte", () => {
    const r = getPeriodRange("custom", AGORA, { de: "2026-12-01", ate: "2026-12-10" });
    expect(rotuloDoIntervalo(r, AGORA)).toBe("1 a 10 dez");
    expect(getPeriodRange("custom", AGORA, { de: "", ate: "2026-12-10" })).toEqual({ start: null, end: null });
  });

  it("o mês corrente diz até hoje, e toda opção tem intervalo", () => {
    expect(rotuloDoIntervalo(getPeriodRange("this_month", AGORA), AGORA)).toBe("1 a 22 dez");
    for (const p of PERIODOS) if (p.valor !== "all") expect(getPeriodRange(p.valor, AGORA).start, p.rotulo).toBeInstanceOf(Date);
  });
});

describe("eixo dos gráficos", () => {
  it("dia que ainda não chegou não vira zero", () => {
    const e = eixoDoTempo(getPeriodRange("this_month", AGORA) as { start: Date; end: Date }, AGORA);
    expect(e.rotulos).toHaveLength(22);
    expect(e.chave(new Date(2026, 11, 23))).toBe(-1);
    expect(e.chave(new Date(2026, 11, 1, 23))).toBe(0);
  });

  it("o ano é por mês, e 'todo o período' começa no primeiro dado", () => {
    const ano = eixoDoTempo(getPeriodRange("this_year", AGORA) as { start: Date; end: Date }, AGORA);
    expect([ano.porMes, ano.rotulos.length, ano.chave(new Date(2026, 4, 20))]).toEqual([true, 12, 4]);
    const tudo = eixoDosDados({ start: null, end: null }, [new Date(2025, 8, 10), new Date(2026, 1, 1)], AGORA);
    expect(tudo.rotulos[0]).toBe("set 25");
    expect(tudo.rotulos).toHaveLength(16);
  });

  it.each([0, 1, 3, 21, 340, 99999])("o teto cobre %d em passos inteiros", (max) => {
    const { teto, passo } = tetoDoEixo(max);
    expect(teto).toBeGreaterThanOrEqual(max);
    expect(Number.isInteger(teto / passo)).toBe(true);
    expect(teto / passo).toBeLessThanOrEqual(6);
  });
});

describe("campos personalizados", () => {
  const campo = (p: Partial<CampoExtra>): CampoExtra => ({ field_key: "k", field_type: "text", is_required: false, label: "K", options: null, ...p }) as CampoExtra;

  it("o código não tem acento, e não toma a chave de um campo da ficha", () => {
    expect(codigoDoCampo(" Número do CRM! ")).toBe("numero_do_crm");
    expect(codigoReservado("contacts", codigoDoCampo("Cidade"))).toBe(true);
    expect(codigoReservado("deals", "cidade")).toBe(false);
  });

  it("obrigatório: vazio falta, zero e 'não' são respostas", () => {
    const campos = [campo({ field_key: "a", field_type: "number", is_required: true }), campo({ field_key: "b", field_type: "checkbox", is_required: true }), campo({ field_key: "c", is_required: true })];
    expect(obrigatorioFaltando(campos, { a: 0, c: "x" })).toBeNull();
    expect(obrigatorioFaltando(campos, { a: 0, c: "" })?.field_key).toBe("c");
    expect(obrigatorioFaltando(campos, {})?.field_key).toBe("a");
  });

  it("lê o valor como se fala, e dado torto não quebra a ficha", () => {
    expect(textoDoCampo(campo({ field_type: "checkbox" }), false)).toBe("Não");
    expect(textoDoCampo(campo({ field_type: "date" }), "2026-09-01")).toBe("01/09/2026");
    expect(textoDoCampo(campo({}), null)).toBe("");
    expect(valoresDe([1])).toEqual({});
    expect(opcoesDoCampo(campo({ options: { a: 1 } }))).toEqual([]);
  });
});
