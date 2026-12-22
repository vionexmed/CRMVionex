// @vitest-environment jsdom
import { describe, expect, it, vi, beforeAll } from "vitest";
import { webcrypto } from "node:crypto";
import { fireEvent, render, screen } from "@testing-library/react";
import { juntarFala, type FalaAoVivo } from "@/components/ligacao/ao-vivo";
import { BarraDaLigacao } from "@/components/ligacao/BarraDaLigacao";
import { TelaDaLigacao } from "@/components/ligacao/TelaDaLigacao";
import { motivoDaFalha, relogio, type EstadoDaChamada } from "@/components/ligacao/telefone";
import { montarAcoesRapidas } from "@/components/negocios/acoes-rapidas";
import { trabalhando } from "@/hooks/queries/useLigacoes";
import { foraDaLigacao } from "@/lib/fora-da-ligacao";
import { paraDiscar } from "../../../supabase/functions/_shared/telefonia/numero";
import { assinaturaConfere, chamar } from "../../../supabase/functions/_shared/telefonia/twilio";

beforeAll(() => {
  if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
  Element.prototype.scrollIntoView = () => {};
});

describe("o número que se disca", () => {
  it.each([
    ["(11) 98888-7777", "+5511988887777"],
    ["0 11 4000-1000", "+551140001000"],
    ["551187654321@s.whatsapp.net", "+5511987654321"],
    ["+1 415 555 0100", "+14155550100"],
    ["98888-7777", null],
    ["", null],
  ])("%s vira %s", (escrito, discado) => expect(paraDiscar(escrito)).toBe(discado));
});

describe("o que vem da operadora", () => {
  // Exemplo publicado na documentação da Twilio.
  const campos = { CallSid: "CA1234567890ABCDE", Caller: "+14158675310", Digits: "1234", From: "+14158675310", To: "+18005551212" };
  const endereco = "https://mycompany.com/myapp.php?foo=1&bar=2";
  it("aceita só a assinatura certa", async () => {
    const { createHmac } = await import("node:crypto");
    const certa = createHmac("sha1", "12345").update(endereco + Object.entries(campos).sort().map(([k, v]) => k + v).join("")).digest("base64");
    expect(await assinaturaConfere("12345", endereco, campos, certa)).toBe(true);
    expect(await assinaturaConfere("outro", endereco, campos, certa)).toBe(false);
    expect(await assinaturaConfere("12345", endereco, { ...campos, To: "+5511900000000" }, certa)).toBe(false);
    expect(await assinaturaConfere("12345", endereco, campos, null)).toBe(false);
  });
  it("só grava quando a empresa escolheu gravar", () => {
    const p = { de: "+551140001000", para: "+5511988887777", aoMudar: "https://x/e" };
    expect(chamar(p)).not.toMatch(/record=/);
    expect(chamar({ ...p, aoGravar: "https://x/g" })).toMatch(/record="record-from-answer-dual"/);
  });
});

describe("a conversa escrita ao vivo", () => {
  const r = (lado: number, transcript: string, is_final: boolean) => ({ type: "Results", is_final, channel_index: [lado, 2], channel: { alternatives: [{ transcript }] } });
  const juntar = (...rs: ReturnType<typeof r>[]) => rs.reduce(juntarFala, [] as FalaAoVivo[]);

  it("o provisório vira texto fechado, sem repetir", () => {
    expect(juntar(r(0, "oi tudo", false), r(0, "Oi, tudo bem?", true))).toEqual([{ quem: "equipe", texto: "Oi, tudo bem?", parcial: "" }]);
  });
  it("frases seguidas da mesma pessoa ficam no mesmo balão", () => {
    expect(juntar(r(1, "Sim.", true), r(1, "Pode mandar.", true))).toEqual([{ quem: "cliente", texto: "Sim. Pode mandar.", parcial: "" }]);
  });
  it("os dois falando juntos não misturam as falas", () => {
    expect(juntar(r(0, "então o prazo", false), r(1, "aham", true), r(0, "Então o prazo é março.", true)))
      .toEqual([{ quem: "equipe", texto: "Então o prazo é março.", parcial: "" }, { quem: "cliente", texto: "aham", parcial: "" }]);
  });
  it("silêncio não cria balão, e o provisório que não deu em nada some", () => {
    expect(juntar(r(0, "", true))).toEqual([]);
    expect(juntar(r(0, "hm", false), r(0, "", true))).toEqual([]);
    expect(juntarFala([], { type: "Metadata" })).toEqual([]);
  });
});

describe("a ligação na tela", () => {
  const chamada: EstadoDaChamada = { nome: "Henrique Dias", fase: "falando", desde: Date.now(), mudo: false, gravando: true };
  const vozes = { current: { eu: 0, outro: 0 } };
  const acoes = () => ({ onMudo: vi.fn(), onTecla: vi.fn(), onDesligar: vi.fn() });

  it("Esc minimiza e não desliga", () => {
    const a = acoes(), onMinimizar = vi.fn();
    render(<TelaDaLigacao chamada={chamada} vozes={vozes} falas={[{ quem: "cliente", texto: "Pode mandar.", parcial: "" }]} aberta onMinimizar={onMinimizar} {...a} />);
    expect(screen.getByText("Gravando")).toBeTruthy();
    expect(screen.getByRole("log").textContent).toContain("Pode mandar.");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onMinimizar).toHaveBeenCalled();
    expect(a.onDesligar).not.toHaveBeenCalled();
  });
  it("a barra desliga, e microfone e teclado esperam alguém atender", () => {
    const a = acoes();
    render(<BarraDaLigacao chamada={{ ...chamada, fase: "chamando" }} vozes={vozes} onAbrir={() => {}} {...a} />);
    expect(screen.getByLabelText<HTMLButtonElement>("Desligar o microfone").disabled).toBe(true);
    expect(screen.getByLabelText<HTMLButtonElement>("Teclado").disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Desligar"));
    expect(a.onDesligar).toHaveBeenCalled();
  });
  it("tocar na barra não fecha a gaveta aberta", () => {
    document.body.innerHTML = '<div class="vx-ligacao"><b></b></div><i></i>';
    const fechar = vi.fn();
    const tocar = (alvo: string) => {
      const e = new Event("x", { cancelable: true });
      Object.defineProperty(e, "target", { value: document.querySelector(alvo) });
      foraDaLigacao(fechar)(e);
      return e.defaultPrevented;
    };
    expect(tocar("b")).toBe(true);
    expect(fechar).not.toHaveBeenCalled();
    expect(tocar("i")).toBe(false);
    expect(fechar).toHaveBeenCalled();
  });
  it("sem telefone conectado, Ligar registra; com ele, liga", () => {
    const deal = { id: "d", contact: { id: "c", first_name: "Ana", last_name: "Lima", phone: "11988887777" } } as never;
    const registrar = vi.fn(), ligar = vi.fn();
    const botao = (l: typeof ligar | null) => montarAcoesRapidas({ deal, registrar, ligar: l }).find((a) => a.chave === "ligar")!;
    botao(null).onClick!();
    expect(registrar).toHaveBeenCalledWith("call");
    botao(ligar).onClick!();
    expect(ligar).toHaveBeenCalledWith({ contato: "c", negocio: "d", nome: "Ana Lima" });
  });
});

describe("textos e tempos", () => {
  it("relógio", () => expect([0, 95, 3725].map(relogio)).toEqual(["0:00", "1:35", "1:02:05"]));
  it("microfone negado diz o que fazer", () => {
    expect(motivoDaFalha({ code: 31401 })).toMatch(/microfone/);
    expect(motivoDaFalha({ message: "O telefone deste contato está incompleto." })).toBe("O telefone deste contato está incompleto.");
  });
  it("para de esperar depois de meia hora", () => {
    expect(trabalhando({ etapa: "resumindo", etapa_em: new Date().toISOString() })).toBe(true);
    expect(trabalhando({ etapa: "resumindo", etapa_em: new Date(Date.now() - 31 * 60_000).toISOString() })).toBe(false);
    expect(trabalhando({ etapa: "pronta", etapa_em: new Date().toISOString() })).toBe(false);
  });
});
