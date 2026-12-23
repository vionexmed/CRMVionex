import { describe, expect, it, vi } from "vitest";
import {
  andar, CONFIG_PADRAO, PAUSA_MAXIMA, novaParte, ESPERA_MAXIMA, ESTADO_NOVO, lerConfig, lerFluxo, LARGURA, MAXIMO_POR_DIA, MODELOS, novoBloco, organizar, problemas, saidasDe,
  type Andamento, type Bloco, type Config, type Entrada, type Estado, type Fluxo, type Ia, type Situacao,
} from "@/lib/atendente";
import { acrescentar, duplicar, ligar, mudarBloco, remover, saidaLivre } from "@/components/atendente/operacoes";

const agora = new Date("2026-12-23T10:00:00-03:00");
const s = (m: Partial<Situacao> = {}): Situacao => ({ agora, nome: "Ana", empresa: "Loja", comEquipe: false, lead: true, primeira: true, automaticasHoje: 0, respostasDaIaHoje: 0, ...m });
const msg = (texto: string): Entrada => ({ tipo: "mensagem", texto });
const fluxo = (blocos: Bloco[], ...setas: string[]): Fluxo => ({ blocos: [novoBloco("inicio", "inicio"), ...blocos], ligacoes: setas.map((x) => { const [de, saida, para] = x.split(" "); return { de, saida, para }; }) });
const cfg = (f: Fluxo, m: Partial<Config> = {}): Config => ({ ...CONFIG_PADRAO, fluxo: f, ...m });
const textos = (r: Andamento) => r.passos.filter((p) => p.tipo === "texto").map((p) => p.valor);
const ia = (m: Partial<Ia> = {}): Ia => ({ escolher: vi.fn(async () => null), conversar: vi.fn(async () => ({ resposta: "Oi!", saida: null, resumo: "" })), ...m });

const caminhos = [{ id: "sim", nome: "Sim", quando: "quero, claro" }, { id: "nao", nome: "Não", quando: "depois, talvez" }];
const quiz = (extra: Partial<Bloco> = {}) => fluxo([
  novoBloco("pergunta", "p", { texto: "Quer um orçamento?", caminhos, opcoes: true, ...extra }), novoBloco("mensagem", "a", { texto: "Ótimo!" }), novoBloco("mensagem", "b", { texto: "Tudo bem." }), novoBloco("mensagem", "c", { texto: "Ainda aí?" }),
], "inicio seguir p", "p sim a", "p nao b", "p sem_resposta c");
const naPergunta: Estado = { ...ESTADO_NOVO, bloco: "p" };

describe("cada resposta segue o seu caminho", () => {
  it("começa pelo início, manda a pergunta e espera", async () => {
    const r = await andar(cfg(quiz()), s(), ESTADO_NOVO, msg("oi"), null);
    expect(textos(r)).toEqual(["Quer um orçamento?\n\n1. Sim\n2. Não"]);
    expect(r).toMatchObject({ trilha: ["inicio", "p"], estado: { bloco: "p" }, passar: null });
  });
  it.each([["1", "Ótimo!"], ["sim", "Ótimo!"], ["claro que quero", "Ótimo!"], ["2", "Tudo bem."], ["NAO", "Tudo bem."], ["talvez", "Tudo bem."]])("sem IA, “%s” leva a “%s”", async (dito, espera) => {
    expect(textos(await andar(cfg(quiz()), s(), naPergunta, msg(dito), null))).toEqual([espera]);
  });
  it("com IA, ela entende o que as palavras não pegam; número e nome exato nem gastam", async () => {
    const x = ia({ escolher: vi.fn(async () => "nao") });
    // "quero" está nas palavras do Sim, mas a frase é um não.
    expect(textos(await andar(cfg(quiz()), s(), naPergunta, msg("agora não quero, obrigado"), x))).toEqual(["Tudo bem."]);
    await andar(cfg(quiz()), s(), naPergunta, msg("1"), x);
    await andar(cfg(quiz()), s(), naPergunta, msg("Não"), x);
    expect(x.escolher).toHaveBeenCalledTimes(1);
  });
  it("IA fora do ar: valem as palavras, e quem administra fica sabendo", async () => {
    const r = await andar(cfg(quiz()), s(), naPergunta, msg("claro"), ia({ escolher: async () => { throw new Error("caiu"); } }));
    expect(textos(r)).toEqual(["Ótimo!"]); expect(r.erroDaIa).toBeInstanceOf(Error);
  });
  it("não entendeu: pergunta de novo uma vez, e na segunda chama a equipe", async () => {
    const r1 = await andar(cfg(quiz()), s(), naPergunta, msg("banana"), null);
    expect(r1.estado).toMatchObject({ bloco: "p", erros: 1 }); expect(textos(r1)[0]).toMatch(/^Não entendi\. Quer um orçamento/);
    expect((await andar(cfg(quiz()), s(), r1.estado, msg("banana"), null)).passar).toBeTruthy();
  });
  it("“Qualquer outra resposta” ligada: segue por ela, sem repetir", async () => {
    const f = ligar(quiz(), "p", "outra", "b");
    expect(textos(await andar(cfg(f), s(), naPergunta, msg("banana"), null))).toEqual(["Tudo bem."]);
  });
});

describe("não respondeu", () => {
  it("vencido o prazo, segue pela saída dele, e a pergunta continua de pé", async () => {
    const c = cfg(quiz({ espera: 60 }));
    expect((await andar(c, s(), ESTADO_NOVO, msg("oi"), null)).esperaMin).toBe(60);
    const r = await andar(c, s(), naPergunta, { tipo: "prazo" }, null);
    expect(textos(r)).toEqual(["Ainda aí?"]);
    expect(r).toMatchObject({ estado: { bloco: "p" }, esperaMin: 0 });
    expect(textos(await andar(c, s(), r.estado, msg("sim"), null))).toEqual(["Ótimo!"]);
  });
  it("sem ninguém esperando, ou com a equipe na conversa, não manda nada", async () => {
    expect((await andar(cfg(quiz()), s(), ESTADO_NOVO, { tipo: "prazo" }, null)).passos).toEqual([]);
    expect((await andar(cfg(quiz()), s({ comEquipe: true }), naPergunta, { tipo: "prazo" }, null)).passos).toEqual([]);
  });
});

describe("blocos", () => {
  it("condição separa por horário, lead e primeira conversa", async () => {
    const f = (condicao: Bloco["condicao"]) => cfg(fluxo([novoBloco("condicao", "k", { condicao }), novoBloco("mensagem", "a", { texto: "sim" }), novoBloco("mensagem", "b", { texto: "nao" })], "inicio seguir k", "k sim a", "k nao b"));
    const noite = new Date("2026-12-23T22:00:00-03:00");
    const ver = async (k: Bloco["condicao"], m: Partial<Situacao>) => textos(await andar(f(k), s(m), ESTADO_NOVO, msg("oi"), null))[0];
    expect([await ver("aberto", {}), await ver("aberto", { agora: noite }), await ver("lead", { lead: false }), await ver("primeira", { primeira: false })]).toEqual(["sim", "nao", "nao", "nao"]);
  });
  it("guarda a resposta, usa nas próximas mensagens e conta tudo à equipe", async () => {
    const c = cfg(fluxo([
      novoBloco("pergunta", "n", { texto: "Seu nome?", guardar: "nome" }), novoBloco("pergunta", "q", { texto: "{nome}, o que procura?", guardar: "Procura" }),
      novoBloco("acao", "t", { acao: "tag", valor: "Quer {procura}" }), novoBloco("equipe", "e", { texto: "Já chamei alguém para falar de {procura}." }),
    ], "inicio seguir n", "n outra q", "q outra t", "t seguir e"));
    const a = await andar(c, s({ nome: "" }), ESTADO_NOVO, msg("oi"), null);
    const b = await andar(c, s({ nome: "" }), a.estado, msg("Oi, me chamo Bia Souza."), null);
    expect(b.passos).toEqual([{ bloco: "n", tipo: "nome", valor: "Bia Souza" }, { bloco: "q", tipo: "texto", valor: "Bia Souza, o que procura?" }]);
    const d = await andar(c, s({ nome: "" }), b.estado, msg("um sofá"), null);
    expect(d.passos).toEqual([{ bloco: "t", tipo: "tag", valor: "Quer um sofá" }, { bloco: "e", tipo: "texto", valor: "Já chamei alguém para falar de um sofá." }]);
    expect(d.passar).toBeTruthy(); expect(d.resumo).toContain("Procura: um sofá");
  });
  it("e-mail que não é e-mail é pedido de novo", async () => {
    const c = cfg(fluxo([novoBloco("pergunta", "p", { texto: "E-mail?", guardar: "email" }), novoBloco("equipe", "e")], "inicio seguir p", "p outra e"));
    expect((await andar(c, s(), naPergunta, msg("não tenho aqui"), null)).estado).toMatchObject({ bloco: "p", erros: 1 });
    expect((await andar(c, s(), naPergunta, msg("é ana@x.com.br, tá?"), null)).passos[0]).toEqual({ bloco: "p", tipo: "email", valor: "ana@x.com.br" });
  });
});

describe("partes e botões", () => {
  it("manda tudo na ordem, com legenda, e pula o que está vazio", async () => {
    const partes = [novaParte("texto", "1", { texto: "Oi, {nome}" }), novaParte("espera", "2", { segundos: 3 }), novaParte("imagem", "3", { caminho: "o/a.png", nome: "a.png", texto: "Para {nome}" }), novaParte("video", "4"), novaParte("texto", "5")];
    const r = await andar(cfg(fluxo([novoBloco("mensagem", "m", { partes })], "inicio seguir m")), s(), ESTADO_NOVO, msg("oi"), null);
    expect(r.passos.map((p) => [p.tipo, p.valor])).toEqual([["texto", "Oi, Ana"], ["espera", "3"], ["arquivo", "Para Ana"]]);
    expect(r.passos[2].arquivo).toEqual({ tipo: "imagem", caminho: "o/a.png", nome: "a.png" });
  });
  it("o botão leva o nome cortado, e o toque nele é entendido sem IA", async () => {
    const longo = [{ id: "x", nome: "Quero um orçamento completo", quando: "" }, caminhos[1]], x = ia();
    const c = cfg(ligar(quiz({ caminhos: longo }), "p", "x", "a"));
    expect((await andar(c, s(), ESTADO_NOVO, msg("oi"), null)).passos[0].botoes).toEqual({ texto: "Quer um orçamento?", nomes: ["Quero um orçamento completo", "Não"] });
    expect(textos(await andar(c, s(), naPergunta, msg("Quero um orçamento c"), x))).toEqual(["Ótimo!"]);
    expect(x.escolher).not.toHaveBeenCalled();
  });
  it("fluxo salvo antes das partes continua mandando o mesmo texto", () => {
    const b = lerFluxo({ blocos: [{ id: "a", tipo: "mensagem", texto: "Olá" }] }).blocos.find((k) => k.id === "a")!;
    expect(b.partes).toEqual([novaParte("texto", "t", { texto: "Olá" })]); expect(lerFluxo({ blocos: [b] }).blocos.find((k) => k.id === "a")).toEqual(b);
  });
  it("pausa tem teto, e arquivo por enviar é avisado", () => {
    const f = lerFluxo({ blocos: [{ id: "a", tipo: "mensagem", partes: [{ id: "1", tipo: "espera", segundos: 900 }, { id: "2", tipo: "texto", texto: "oi" }, { id: "3", tipo: "audio" }] }], ligacoes: [{ de: "inicio", saida: "seguir", para: "a" }] });
    expect(f.blocos.find((b) => b.id === "a")!.partes[0].segundos).toBe(PAUSA_MAXIMA);
    expect(problemas(cfg(f), true).map((p) => p.texto)).toEqual(["Falta enviar um arquivo."]);
  });
});

describe("conversa com IA", () => {
  const f = fluxo([novoBloco("ia", "i", { texto: "Tire dúvidas.", caminhos: [{ id: "x", nome: "Quer comprar", quando: "" }] }), novoBloco("equipe", "e", { texto: "Já vem alguém." })], "inicio seguir i", "i x e");
  it("fica no bloco até uma saída valer, e então segue a seta", async () => {
    const x = ia();
    const a = await andar(cfg(f), s(), ESTADO_NOVO, msg("tem azul?"), x);
    expect(a).toMatchObject({ estado: { bloco: "i" }, falasDaIa: 1, passar: null });
    const b = await andar(cfg(f), s(), a.estado, msg("quero"), ia({ conversar: async () => ({ resposta: "Combinado!", saida: "x", resumo: "Quer azul" }) }));
    expect(textos(b)).toEqual(["Combinado!", "Já vem alguém."]); expect(b.resumo).toContain("Quer azul");
  });
  it.each([
    ["sem chave", null, 0], ["no limite do dia", ia(), CONFIG_PADRAO.ia.limite],
    ["com a IA fora do ar", ia({ conversar: async () => { throw new Error("caiu"); } }), 0],
  ])("%s, a equipe assume e a pessoa é avisada", async (_n, x, usadas) => {
    const r = await andar(cfg(f), s({ respostasDaIaHoje: usadas }), ESTADO_NOVO, msg("tem azul?"), x);
    expect(r.passar).toBeTruthy();
  });
  it("saída que a IA inventou não vale", async () => {
    expect((await andar(cfg(f), s(), ESTADO_NOVO, msg("oi"), ia({ conversar: async () => ({ resposta: "Oi", saida: "apagar_tudo", resumo: "" }) }))).estado.bloco).toBe("i");
  });
});

describe("freios", () => {
  it("pedir uma pessoa vence qualquer bloco", async () => expect((await andar(cfg(quiz()), s(), naPergunta, msg("quero falar com um atendente"), ia())).passar).toBe("Pediu para falar com uma pessoa."));
  it("terminou: cala até a hora de recomeçar", async () => {
    const fim: Estado = { ...ESTADO_NOVO, terminouEm: new Date(agora.getTime() - 2 * 3_600_000) };
    expect((await andar(cfg(quiz()), s(), fim, msg("oi"), null)).calado).toBeTruthy();
    expect((await andar(cfg(quiz(), { recomecar_horas: 1 }), s(), fim, msg("oi"), null)).estado.bloco).toBe("p");
  });
  it("setas em círculo sem pergunta, e robô contra robô, param sozinhos", async () => {
    const volta = cfg(fluxo([novoBloco("acao", "a", { valor: "x" }), novoBloco("acao", "b", { valor: "y" })], "inicio seguir a", "a seguir b", "b seguir a"));
    expect((await andar(volta, s(), ESTADO_NOVO, msg("oi"), null)).passar).toContain("voltas");
    expect((await andar(cfg(quiz()), s({ automaticasHoje: MAXIMO_POR_DIA }), naPergunta, msg("1"), null))).toMatchObject({ passos: [], passar: expect.any(String) });
  });
  it("bloco apagado enquanto alguém respondia: a conversa recomeça", async () => expect((await andar(cfg(quiz()), s(), { ...ESTADO_NOVO, bloco: "sumiu" }, msg("1"), null)).estado.bloco).toBe("p"));
  it("só leads", async () => expect((await andar(cfg(quiz(), { publico: "leads" }), s({ lead: false }), ESTADO_NOVO, msg("oi"), null)).passos).toEqual([]));
});

describe("fluxo gravado", () => {
  it("seta para bloco ou saída que não existe, bloco repetido e segundo início caem", () => {
    const f = lerFluxo({ blocos: [{ id: "a", tipo: "mensagem", espera: 99_999 }, { id: "a", tipo: "equipe" }, { id: "z", tipo: "inicio" }, { id: "w", tipo: "hacker" }, 7],
      ligacoes: [{ de: "inicio", saida: "seguir", para: "a" }, { de: "inicio", saida: "seguir", para: "w" }, { de: "a", saida: "nada", para: "w" }, { de: "a", saida: "seguir", para: "fora" }, { de: "a", saida: "seguir", para: "inicio" }] });
    expect(f.blocos.map((b) => [b.id, b.tipo])).toEqual([["inicio", "inicio"], ["a", "mensagem"], ["w", "mensagem"]]);
    expect(f.blocos[1].espera).toBe(ESPERA_MAXIMA);
    expect(f.ligacoes).toEqual([{ de: "inicio", saida: "seguir", para: "a" }]);
  });
  it("os modelos prontos passam inteiros pela leitura e só o que é da empresa falta neles", () => {
    for (const m of MODELOS) {
      expect(lerFluxo(m.fluxo), m.nome).toEqual(m.fluxo);
      if (m.id !== "vazio") expect(problemas(lerConfig({ fluxo: m.fluxo, ia: { sobre: "Loja" } }), true), m.nome).toEqual([]);
    }
  });
  it("organizar põe todo bloco à direita de quem o chama, sem sobrepor, mesmo com laço", () => {
    for (const m of [...MODELOS.map((x) => x.fluxo), organizar(ligar(quiz({ espera: 60 }), "b", "seguir", "p"))]) {
      const f = organizar(m), x = new Map(f.blocos.map((b) => [b.id, b]));
      for (const a of f.blocos) for (const b of f.blocos) if (a.id < b.id) expect(Math.abs(a.x - b.x) >= LARGURA || Math.abs(a.y - b.y) >= 60, `${a.id} e ${b.id}`).toBe(true);
      for (const l of f.ligacoes) if (!(l.de === "b" && l.para === "p")) expect(x.get(l.para)!.x).toBeGreaterThan(x.get(l.de)!.x);
    }
  });
  it("diz o que falta, e só o início solto impede de ligar", () => {
    const f = fluxo([novoBloco("mensagem", "a"), novoBloco("ia", "i")]);
    expect(problemas(cfg(f), false).filter((p) => p.bloqueia).map((p) => p.bloco)).toEqual(["inicio"]);
    expect(problemas(cfg(ligar(ligar(f, "inicio", "seguir", "a"), "a", "seguir", "i")), false).map((p) => p.texto)).toEqual(["Escreva a mensagem.", "Falta a chave da IA, em Ajustes."]);
  });
});

describe("mexer no quadro", () => {
  it("uma saída tem uma seta; a nova toma o lugar", () => expect(ligar(quiz(), "p", "sim", "b").ligacoes.filter((l) => l.de === "p" && l.saida === "sim")).toEqual([{ de: "p", saida: "sim", para: "b" }]));
  it("nada entra no início nem em si mesmo", () => { expect(ligar(quiz(), "a", "seguir", "inicio").ligacoes).toHaveLength(4); expect(ligar(quiz(), "a", "seguir", "a").ligacoes).toHaveLength(4); });
  it("apagar o caminho ou o bloco leva as setas junto, e o início não se apaga", () => {
    expect(mudarBloco(quiz(), "p", { caminhos: [caminhos[0]] }).ligacoes.some((l) => l.saida === "nao")).toBe(false);
    expect(remover(quiz(), ["p", "inicio"])).toMatchObject({ ligacoes: [], blocos: [{ id: "inicio" }, { id: "a" }, { id: "b" }, { id: "c" }] });
  });
  it("bloco novo entra ligado na primeira saída livre; a cópia vem sem setas", () => {
    const f = quiz();
    expect(saidaLivre(f, "p")).toBe("outra");
    expect(acrescentar(f, "equipe", "n", { x: 1.4, y: 2 }, { bloco: "p", saida: "outra" }).ligacoes).toContainEqual({ de: "p", saida: "outra", para: "n" });
    const d = duplicar(f, "p", "n");
    expect(saidasDe(d.blocos[d.blocos.length - 1])).toEqual(saidasDe(f.blocos[1])); expect(d.ligacoes).toEqual(f.ligacoes);
  });
});
