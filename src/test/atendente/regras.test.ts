import { describe, expect, it } from "vitest";
import { momento } from "@/components/atendente/simulacao";
import { CONFIG_PADRAO, contemPalavra, estaAberto, estaComEquipe, lerConfig, MAXIMO_POR_DIA, preencher, primeiroNome } from "@/lib/atendente";

/** Quarta, 23/12/2026, em Brasília (UTC-3). */
const as = (hora: string) => new Date(`2026-12-23T${hora}:00-03:00`);

describe("horário da empresa", () => {
  it("usa o relógio do fuso dela, com início dentro e fim fora", () => {
    expect(["07:59", "08:00", "17:59", "18:00"].map((h) => estaAberto(CONFIG_PADRAO, as(h)))).toEqual([false, true, true, false]);
    expect(estaAberto({ ...CONFIG_PADRAO, fuso: "America/Rio_Branco" }, as("09:00"))).toBe(false);
  });
  it("atravessa a meia-noite, e fuso inválido não derruba", () => {
    const c = { ...CONFIG_PADRAO, horario: CONFIG_PADRAO.horario.map((h, i) => ({ ...h, aberto: i === 3, de: "18:00", ate: "02:00" })) };
    expect(estaAberto(c, as("23:00"))).toBe(true);
    expect(estaAberto(c, new Date("2026-12-24T01:30:00-03:00"))).toBe(true);
    expect(estaAberto(c, new Date("2026-12-24T03:00:00-03:00"))).toBe(false);
    expect(() => estaAberto({ ...c, fuso: "Lua/Mar" }, as("10:00"))).not.toThrow();
  });
  it("o teste acha a próxima hora aberta e a próxima fechada", () => {
    expect(estaAberto(CONFIG_PADRAO, momento(CONFIG_PADRAO, "aberto", as("22:00")))).toBe(true);
    expect(estaAberto(CONFIG_PADRAO, momento(CONFIG_PADRAO, "fechado", as("10:00")))).toBe(false);
  });
});

describe("texto", () => {
  it("palavra inteira, sem acento nem maiúscula", () => {
    expect(contemPalavra("Qual o PRECO?", "preço, valor")).toBe(true);
    expect(contemPalavra("bom dia pessoal", "pessoa")).toBe(false);
    expect(contemPalavra("qualquer coisa", " , ")).toBe(false);
  });
  it("sem o nome, a vírgula some junto; o que a pessoa respondeu entra pelo nome dado", () => {
    const v = { nome: "", empresa: "Loja", agora: as("15:00"), fuso: "America/Sao_Paulo", dados: { "O que procura": "sofá" } };
    expect(preencher("{saudacao}, {nome}! Aqui é da {empresa}.", v)).toBe("Boa tarde! Aqui é da Loja.");
    expect(preencher("Sobre {o que procura}: {inexistente}", v)).toBe("Sobre sofá:");
    expect([primeiroNome("WhatsApp +5511999"), primeiroNome("Ana Lima")]).toEqual(["", "Ana"]);
  });
});

describe("configuração gravada e quem está com a conversa", () => {
  it("campo torto, a mais ou fora do limite não passa", () => {
    const c = lerConfig({ publico: "x", horario: "hoje", recomecar_horas: 0, ia: { limite: 999, modelo: "zzz" }, equipe: { pausa_horas: -4 } });
    expect(c).toMatchObject({ publico: "todos", recomecar_horas: 1, ia: { limite: MAXIMO_POR_DIA, modelo: "melhor" }, equipe: { pausa_horas: 1 } });
    expect(c.horario).toHaveLength(7);
    expect(lerConfig(null)).toEqual(CONFIG_PADRAO);
  });
  it("a equipe segura a conversa até a pausa vencer ou alguém devolver", () => {
    const agora = as("12:00").getTime(), h = (n: number) => new Date(agora - n * 3_600_000).toISOString();
    const base = { pausadoAte: null as string | null, liberadoEm: null as string | null, ultimaDaEquipe: h(2), pausaHoras: 24, agora };
    expect(estaComEquipe(base)).toBe(true);
    expect(estaComEquipe({ ...base, liberadoEm: h(1) })).toBe(false);
    expect(estaComEquipe({ ...base, ultimaDaEquipe: h(25) })).toBe(false);
    expect(estaComEquipe({ ...base, ultimaDaEquipe: null, pausadoAte: h(-1) })).toBe(true);
  });
});
