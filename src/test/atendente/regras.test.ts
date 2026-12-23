import { describe, expect, it } from "vitest";
import { momento } from "@/components/atendente/simulacao";
import { assinatura, CONFIG_PADRAO, contemPalavra, decidir, estaAberto, estaComEquipe, lerConfig, MAXIMO_POR_DIA, preencher, primeiroNome, soSaudacao, type Config, type Situacao } from "@/lib/atendente";

/** Quarta, 23/12/2026, em Brasília (UTC-3). */
const as = (hora: string) => new Date(`2026-12-23T${hora}:00-03:00`);
const cfg = (m: { [K in keyof Config]?: Partial<Config[K]> } = {}) => lerConfig(Object.fromEntries(Object.entries({ ...CONFIG_PADRAO, ...m }).map(([k, v]) =>
  [k, v && typeof v === "object" && !Array.isArray(v) ? { ...(CONFIG_PADRAO[k as keyof Config] as object), ...v } : v])));
const s = (m: Partial<Situacao> = {}): Situacao => ({
  texto: "Oi", agora: as("10:00"), nome: "Ana", empresa: "Loja", diasParada: null, comEquipe: false, lead: true, menuAberto: false,
  errosDeMenu: 0, avisadoEm: null, automaticasHoje: 0, respostasDaIaHoje: 0, iaDisponivel: true, ...m,
});
const menu = { ligado: true, texto: "Escolha:", opcoes: [
  { titulo: "Quero comprar", acao: "ia" as const, texto: "Pergunte a cidade." }, { titulo: "Endereço", acao: "responder" as const, texto: "Rua A, 10." }, { titulo: "Suporte", acao: "equipe" as const, texto: "" },
] };

describe("horário da empresa", () => {
  it("usa o relógio do fuso dela, com início dentro e fim fora", () => {
    const c = cfg();
    expect(["07:59", "08:00", "17:59", "18:00"].map((h) => estaAberto(c, as(h)))).toEqual([false, true, true, false]);
    expect(estaAberto(cfg({ fuso: "America/Rio_Branco" as never }), as("09:00"))).toBe(false);
  });
  it("atravessa a meia-noite, e fuso inválido não derruba", () => {
    const horario = CONFIG_PADRAO.horario.map((h, i) => ({ ...h, aberto: i === 3, de: "18:00", ate: "02:00" }));
    const c = { ...CONFIG_PADRAO, horario };
    expect(estaAberto(c, as("23:00"))).toBe(true);
    expect(estaAberto(c, new Date("2026-12-24T01:30:00-03:00"))).toBe(true);
    expect(estaAberto(c, new Date("2026-12-24T03:00:00-03:00"))).toBe(false);
    expect(() => estaAberto({ ...c, fuso: "Lua/Mar" }, as("10:00"))).not.toThrow();
  });
  it("o teste acha a próxima hora aberta e a próxima fechada", () => {
    const c = cfg();
    expect(estaAberto(c, momento(c, "aberto", as("22:00")))).toBe(true);
    expect(estaAberto(c, momento(c, "fechado", as("10:00")))).toBe(false);
  });
});

describe("texto", () => {
  it("palavra inteira, sem acento nem maiúscula", () => {
    expect(contemPalavra("Qual o PRECO?", "preço, valor")).toBe(true);
    expect(contemPalavra("bom dia pessoal", "pessoa")).toBe(false);
    expect(contemPalavra("qualquer coisa", " , ")).toBe(false);
  });
  it("sem o nome, a vírgula some junto", () => {
    expect(preencher("{saudacao}, {nome}! Aqui é da {empresa}.", { nome: "", empresa: "Loja", agora: as("15:00"), fuso: "America/Sao_Paulo" })).toBe("Boa tarde! Aqui é da Loja.");
    expect(primeiroNome("WhatsApp +5511999")).toBe("");
    expect(primeiroNome("Ana Lima")).toBe("Ana");
  });
  it("saudação não é pedido", () => { expect(soSaudacao("Oi, bom dia! Tudo bem?")).toBe(true); expect(soSaudacao("Oi, quanto custa?")).toBe(false); });
});

describe("o que o atendente decide", () => {
  it("cala quando a equipe está na conversa ou o contato não é do público", () => {
    expect(decidir(cfg(), s({ comEquipe: true }))).toMatchObject({ texto: null, passar: null, ia: null });
    expect(decidir({ ...cfg(), publico: "leads" }, s({ lead: false })).calado).toContain("Só leads");
  });
  it("boas-vindas saem só na conversa nova", () => {
    expect(decidir(cfg(), s()).texto).toBe("Bom dia, Ana! Aqui é da Loja. Recebemos sua mensagem e já vamos te atender.");
    expect(decidir(cfg(), s({ diasParada: 1 })).texto).toBeNull();
  });
  it("aviso de fechado sai uma vez por período", () => {
    const c = cfg({ boas_vindas: { ligado: false }, fora_do_horario: { ligado: true } });
    expect(decidir(c, s({ agora: as("22:00") }))).toMatchObject({ avisou: true, modulos: ["fora_do_horario"] });
    expect(decidir(c, s({ agora: as("23:00"), avisadoEm: as("22:00") })).texto).toBeNull();
    expect(decidir(c, s()).avisou).toBe(false);
  });
  it("pedir uma pessoa vence todo o resto", () => {
    expect(decidir(cfg({ menu, ia: { ligado: true } }), s({ texto: "quero falar com um atendente", menuAberto: true }))).toMatchObject({ passar: "Pediu para falar com uma pessoa.", ia: null, modulos: ["equipe"] });
  });
  it("menu: número, título, erro uma vez e equipe na segunda", () => {
    const c = cfg({ boas_vindas: { ligado: false }, menu });
    expect(decidir(c, s())).toMatchObject({ menuAberto: true, texto: "Escolha:\n\n1. Quero comprar\n2. Endereço\n3. Suporte" });
    const aberto = { menuAberto: true, diasParada: 0 };
    expect(decidir(c, s({ ...aberto, texto: "2" })).texto).toBe("Rua A, 10.");
    expect(decidir(c, s({ ...aberto, texto: "endereco" })).texto).toBe("Rua A, 10.");
    expect(decidir(c, s({ ...aberto, texto: "3" })).passar).toContain("Suporte");
    expect(decidir(c, s({ ...aberto, texto: "banana" }))).toMatchObject({ errosDeMenu: 1, menuAberto: true, passar: null });
    expect(decidir(c, s({ ...aberto, texto: "banana", errosDeMenu: 1 })).passar).toContain("Não escolheu");
  });
  it("opção que chama a IA leva a instrução; sem IA, a conversa não morre", () => {
    const c = cfg({ boas_vindas: { ligado: false }, menu, ia: { ligado: true } });
    expect(decidir(c, s({ menuAberto: true, diasParada: 0, texto: "1" })).ia?.instrucao).toContain("Pergunte a cidade.");
    const sem = decidir(c, s({ menuAberto: true, diasParada: 0, texto: "1", iaDisponivel: false }));
    expect(sem.ia).toBeNull(); expect(sem.texto ?? sem.passar).toBeTruthy();
  });
  it("com IA, quem já chega perguntando pula o menu", () => {
    const c = cfg({ menu, ia: { ligado: true } });
    expect(decidir(c, s({ texto: "Quanto custa?" }))).toMatchObject({ ia: { instrucao: "" }, menuAberto: false });
    expect(decidir(c, s({ texto: "Oi" })).menuAberto).toBe(true);
  });
  it("resposta por palavra dispensa a IA", () => {
    expect(decidir(cfg({ ia: { ligado: true }, respostas: { ligado: true, itens: [{ palavras: "pix", texto: "Aceitamos." }] } }), s({ diasParada: 0, texto: "aceita pix?" }))).toMatchObject({ texto: "Aceitamos.", ia: null });
  });
  it("tetos: IA por conversa e automáticas por dia", () => {
    const c = cfg({ ia: { ligado: true, limite: 5 } });
    expect(decidir(c, s({ diasParada: 0, texto: "e aí, quanto custa?", respostasDaIaHoje: 5 }))).toMatchObject({ ia: null, passar: expect.stringContaining("limite") });
    expect(decidir(c, s({ automaticasHoje: MAXIMO_POR_DIA }))).toMatchObject({ texto: null, ia: null, passar: expect.any(String) });
  });
  it("IA só fora do horário respeita o relógio; áudio vai para a equipe", () => {
    const c = cfg({ boas_vindas: { ligado: false }, ia: { ligado: true, quando: "fora_do_horario" } });
    expect(decidir(c, s({ texto: "Quanto custa?" })).ia).toBeNull();
    expect(decidir(c, s({ texto: "Quanto custa?", agora: as("22:00") })).ia).not.toBeNull();
    expect(decidir(c, s({ texto: "", agora: as("22:00") })).passar).toContain("áudio");
  });
});

describe("configuração gravada e quem está com a conversa", () => {
  it("campo torto, a mais ou fora do limite não passa", () => {
    const c = lerConfig({ publico: "x", horario: "hoje", ia: { limite: 999, modelo: "zzz", coletar: ["a", 1] }, menu: { opcoes: Array(20).fill({ titulo: "a", acao: "apagar" }) }, equipe: { pausa_horas: -4 } });
    expect(c).toMatchObject({ publico: "todos", ia: { limite: MAXIMO_POR_DIA, modelo: "melhor", coletar: ["a"] }, equipe: { pausa_horas: 1 } });
    expect(c.horario).toHaveLength(7); expect(c.menu.opcoes).toHaveLength(9); expect(c.menu.opcoes[0].acao).toBe("responder");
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
  it("quem assina é o módulo que resolveu", () => {
    expect(assinatura(["boas_vindas", "menu"])).toBe("menu"); expect(assinatura(["ia", "equipe"])).toBe("equipe"); expect(assinatura(["boas_vindas"])).toBe("boas_vindas");
  });
});
