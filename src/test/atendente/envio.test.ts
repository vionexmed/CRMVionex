import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { provedorMeta } from "../../../supabase/functions/_shared/whatsapp/meta";
import { provedorEvolution } from "../../../supabase/functions/_shared/whatsapp/evolution";

const pedir = vi.fn();
const cred = { provider: "meta", token: "t", wabaId: "w", serverUrl: "https://servidor.exemplo.com" }, rota = { origem: "n1", para: "5511" };
const corpo = () => JSON.parse(pedir.mock.calls[0][1].body);
const nomes = (n: number) => Array.from({ length: n }, (_, i) => `Opção ${i + 1}`);

describe("envio de botões e arquivos", () => {
  beforeEach(() => { pedir.mockReset().mockImplementation(async () => new Response(JSON.stringify({ messages: [{ id: "x" }], key: { id: "x" } }))); vi.stubGlobal("fetch", pedir); });
  afterEach(() => vi.unstubAllGlobals());

  it("oficial: até 3 são botões; de 4 em diante, uma lista", async () => {
    await provedorMeta.enviarOpcoes(cred, rota, { texto: "Quer?", nomes: nomes(3), numerado: "n" });
    expect(corpo().interactive).toMatchObject({ type: "button", action: { buttons: [{ reply: { id: "1", title: "Opção 1" } }, {}, {}] } });
    pedir.mockClear();
    await provedorMeta.enviarOpcoes(cred, rota, { texto: "Quer?", nomes: nomes(4), numerado: "n" });
    expect(corpo().interactive.action.sections[0].rows).toHaveLength(4);
  });
  it.each([["nome repetido depois do corte", ["Quero um orçamento agora", "Quero um orçamento amanhã"], "Quer?"], ["texto longo demais", ["Sim"], "a".repeat(1025)]])("oficial: %s vai como lista numerada, em vez de ser recusado", async (_n, x, texto) => {
    await provedorMeta.enviarOpcoes(cred, rota, { texto, nomes: x, numerado: "1. A" });
    expect(corpo()).toMatchObject({ type: "text", text: { body: "1. A" } });
  });
  it("oficial: arquivo com nome e legenda", async () => {
    await provedorMeta.enviarArquivo(cred, rota, { tipo: "arquivo", url: "https://x/a.pdf", legenda: "Tabela", nome: "Preços.pdf" });
    expect(corpo()).toMatchObject({ type: "document", document: { link: "https://x/a.pdf", caption: "Tabela", filename: "Preços.pdf" } });
  });
  it("QR code: pergunta numerada, e cada arquivo pelo caminho dele", async () => {
    await provedorEvolution.enviarOpcoes(cred, rota, { texto: "Quer?", nomes: ["Sim"], numerado: "Quer?\n\n1. Sim" });
    await provedorEvolution.enviarArquivo(cred, rota, { tipo: "imagem", url: "https://x/a.png", legenda: "", nome: "a.png" });
    await provedorEvolution.enviarArquivo(cred, rota, { tipo: "audio", url: "https://x/a.mp3", legenda: "", nome: "a.mp3" });
    expect(pedir.mock.calls.map((c) => String(c[0]).split("/message/")[1])).toEqual(["sendText/n1", "sendMedia/n1", "sendWhatsAppAudio/n1"]);
    expect(corpo().text).toBe("Quer?\n\n1. Sim");
  });
  it("o eco do documento com legenda volta com a legenda: é assim que o robô se reconhece", () => {
    const eco = (message: object) => provedorEvolution.lerWebhook({ event: "messages.upsert", instance: "n1", data: { key: { id: "1", remoteJid: "5511@s.whatsapp.net", fromMe: true }, message } })[0];
    expect(eco({ documentWithCaptionMessage: { message: { documentMessage: { caption: "Tabela", fileName: "a.pdf" } } } })).toMatchObject({ texto: "Tabela" });
    expect(eco({ documentMessage: { caption: "", fileName: "a.pdf" } })).toMatchObject({ texto: "a.pdf" });
    expect(eco({ imageMessage: {} })).toMatchObject({ texto: "[image]" });
  });
});
