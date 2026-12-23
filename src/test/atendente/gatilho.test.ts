import { describe, expect, it } from "vitest";
import { CONFIG_PADRAO, dispara, encobertoPor, escolherFluxo, lerFluxo, lerGatilho, montar, novaParte, novoBloco, novoGatilho, numaMensagemSo, primeiroNome, problemas, type Bloco, type Gatilho, type Passo } from "@/lib/atendente";

const evento = (texto: string, publicacao = "p1") => ({ tipo: "comentario" as const, texto, publicacao });
const quero = novoGatilho("comentario", { palavras: "quero, 🔥" });

describe("quando um fluxo do Instagram começa", () => {
  it.each([["QUERO!!", true], ["querosene", false], ["🔥🔥", true], ["lindo", false]])("“%s” com as palavras “quero, 🔥”: %s", (texto, sim) => { expect(dispara(quero, evento(texto))).toBe(sim); });
  it("sem palavra vale tudo, e só na publicação escolhida", () => {
    const g = novoGatilho("comentario", { publicacoes: [{ id: "p1", legenda: "" }] });
    expect([dispara(g, evento("oi")), dispara(g, evento("oi", "p2")), dispara(g, { tipo: "live", texto: "oi" })]).toEqual([true, false, false]);
  });
  it("entre os que servem, vence o mais específico, e no empate o mais antigo", () => {
    const f = (gatilho: Gatilho, nome: string) => ({ gatilho, nome });
    const todos = [f(novoGatilho("comentario"), "geral"), f(quero, "palavra"), f(novoGatilho("comentario"), "outro"), f(novoGatilho("comentario", { palavras: "quero", publicacoes: [{ id: "p1", legenda: "" }] }), "palavra no post")];
    expect(["oi", "quero"].map((t) => escolherFluxo(todos, evento(t))?.nome)).toEqual(["geral", "palavra no post"]);
    expect(escolherFluxo(todos, evento("quero", "p2"))?.nome).toBe("palavra");
  });
  it("avisa do fluxo que nunca começa porque outro responde sempre no lugar", () => {
    const g = (m: Partial<Gatilho> = {}) => ({ gatilho: novoGatilho("comentario", m) }), post = (...ids: string[]) => ids.map((id) => ({ id, legenda: "" }));
    const igual = (a: Partial<Gatilho>, b: Partial<Gatilho>) => { const [x, y] = [g(a), g(b)]; return [encobertoPor([x, y], y) === x, encobertoPor([x, y], x)]; };
    expect(igual({}, {})).toEqual([true, null]);
    expect(igual({ palavras: "quero, link" }, { palavras: "Quero" })).toEqual([true, null]);
    expect(igual({ palavras: "quero" }, { palavras: "quero, link" })).toEqual([false, null]);
    expect(igual({ publicacoes: post("1", "2") }, { publicacoes: post("2") })).toEqual([true, null]);
    // O mais específico vence, então o geral antigo não encobre.
    expect(igual({}, { palavras: "quero" })).toEqual([false, null]);
  });
  it("o gravado volta inteiro, e lixo vira um gatilho que serve", () => {
    const g = novoGatilho("comentario", { palavras: "a", respostas: ["Oi"], publicacoes: [{ id: "1", legenda: "x" }] });
    expect(lerFluxo(JSON.parse(JSON.stringify(montar([], "", g)))).gatilho).toEqual(g);
    expect(lerGatilho({ tipo: "x", publicacoes: [{}], respostas: [1, "ok"] })).toEqual(novoGatilho("direct", { respostas: ["ok"] }));
  });
  it("o @ e o número provisório não são nome de gente", () => { expect(["@ana.lima", "Instagram 17841", "✨ Ana Lima"].map(primeiroNome)).toEqual(["", "", "Ana"]); });
});

describe("quem só comentou recebe uma mensagem só", () => {
  it("junta os textos, tira arquivos e pausas, e mantém botões e ações", () => {
    const passos: Passo[] = [
      { bloco: "a", tipo: "publico", valor: "Olhe o direct" }, { bloco: "a", tipo: "texto", valor: "Oi!" }, { bloco: "a", tipo: "espera", valor: "2" },
      { bloco: "a", tipo: "arquivo", valor: "", arquivo: { tipo: "imagem", caminho: "x", nome: "" } }, { bloco: "a", tipo: "tag", valor: "Veio do post" }, { bloco: "b", tipo: "texto", valor: "Quer?\n\n1. Sim", botoes: { texto: "Quer?", nomes: ["Sim"] } },
    ];
    expect(numaMensagemSo(passos)).toEqual([passos[0], passos[4], { bloco: "b", tipo: "texto", valor: "Oi!\n\nQuer?\n\n1. Sim", botoes: { texto: "Oi!\n\nQuer?", nomes: ["Sim"] } }]);
  });
  const avisos = (blocos: Bloco[], setas: string, g = novoGatilho("comentario")) => problemas({ ...CONFIG_PADRAO, fluxo: montar(blocos, setas, g) }, true).map((p) => `${p.bloco}: ${p.texto.split(/[.:]/)[0]}`);
  it("a tela avisa o que o Instagram não deixaria sair", () => {
    const foto = novoBloco("mensagem", "m", { partes: [novaParte("imagem", "i", { caminho: "a/b.png" })] }), segue = novoBloco("condicao", "s", { condicao: "segue" });
    expect(avisos([foto, segue], "inicio seguir m\nm seguir s\ns sim m")).toEqual(["m: Quem comentou só recebe texto até responder", "s: O Instagram só diz quem segue depois que a pessoa responde no direct"]);
    const pergunta = novoBloco("pergunta", "p", { texto: "Quer?", espera: 60 });
    expect(avisos([pergunta, foto, novoBloco("mensagem", "l", { texto: "Oi?" })], "inicio seguir p\np outra m\np sem_resposta l")).toEqual(["l: Não chega a quem só comentou"]);
    expect(avisos([foto], "inicio seguir m", novoGatilho("direct"))).toEqual([]);
  });
  it("responder só em público já é um fluxo", () => {
    expect(avisos([], "", novoGatilho("comentario", { respostas: ["Obrigado!"] }))).toEqual([]);
    expect(avisos([], "")).toHaveLength(1);
  });
});
