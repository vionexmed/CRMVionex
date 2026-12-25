// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { criarCorpo, lugarDe, parou, passo } from "@/components/erro/fisica";
import { Personagem } from "@/components/erro/Personagem";
import { montarPecas } from "@/components/erro/pecas";
import { DA_CASA, ELENCO, FALAS, PERSONAGENS } from "@/components/erro/personagens";
import { ehFalhaDeArquivo } from "@/lib/lazy-chunk";
import NotFound from "@/pages/NotFound";

let quebra: string | null = null;
const Tela = () => { if (quebra) throw new Error(quebra); return <p>no ar</p>; };
const rede = (com: boolean) => vi.spyOn(navigator, "onLine", "get").mockReturnValue(com);
beforeEach(() => { quebra = "Cannot read properties of undefined"; vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe("a tela que caiu", () => {
  it("arrumar desenha de novo; se cair outra vez, oferece recarregar e o suporte", async () => {
    render(<ErrorBoundary><Tela /></ErrorBoundary>);
    expect(screen.getByRole("heading", { name: "Esta tela caiu" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Arrumar a tela" }));
    expect(await screen.findByRole("heading", { name: "Caiu de novo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recarregar a página" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Avisar o suporte" }).getAttribute("href")).toMatch(/^mailto:.*Cannot%20read/);
  });
  it("o que falhou por um instante volta com um toque", async () => {
    render(<ErrorBoundary><Tela /></ErrorBoundary>);
    quebra = null;
    fireEvent.click(screen.getByRole("button", { name: "Arrumar a tela" }));
    expect(await screen.findByText("no ar")).toBeTruthy();
  });
  it("o texto técnico fica guardado, e trocar de tela esquece o erro", () => {
    const { rerender } = render(<ErrorBoundary chave="/a"><Tela /></ErrorBoundary>);
    expect(screen.getByText("Cannot read properties of undefined").closest("details")!.open).toBe(false);
    quebra = null;
    rerender(<ErrorBoundary chave="/b"><Tela /></ErrorBoundary>);
    expect(screen.getByText("no ar")).toBeTruthy();
  });
  it("sem internet, volta sozinha quando ela volta", async () => {
    rede(false);
    render(<ErrorBoundary><Tela /></ErrorBoundary>);
    expect(screen.getByRole("heading", { name: "Cadê a internet?" })).toBeTruthy();
    quebra = null;
    act(() => { window.dispatchEvent(new Event("online")); });
    expect(await screen.findByText("no ar")).toBeTruthy();
  });
  it("arquivo que não veio pede para recarregar: desenhar de novo não o busca", () => {
    quebra = "Importing a module script failed.";
    render(<ErrorBoundary><Tela /></ErrorBoundary>);
    expect(screen.getByRole("heading", { name: "Tem versão nova do CRM" })).toBeTruthy();
    expect(ehFalhaDeArquivo("'text/html' is not a valid JavaScript MIME type.")).toBe(true);
    expect(ehFalhaDeArquivo("x is not a function")).toBe(false);
  });
  it("endereço errado: só oferece voltar a quem tem para onde", () => {
    render(<MemoryRouter initialEntries={["/nada"]}><NotFound /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Ir para o Início" }).getAttribute("href")).toBe("/dashboard");
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
  });
});

describe("a turma", () => {
  it("todo mundo tem as duas caras no lugar, dois olhos e o que dizer", () => {
    for (const [nome, p] of Object.entries(PERSONAGENS)) {
      for (const cara of ["", "-susto"]) expect(existsSync(`public/personagens/${nome}${cara}.webp`), nome + cara).toBe(true);
      // Olho fechado não tem pupila; no susto os dois abrem.
      expect(p.susto.length, nome).toBe(2);
      expect(p.normal.length, nome).toBeLessThanOrEqual(2);
      expect(FALAS[nome.split("_")[0] as keyof typeof FALAS]?.length, nome).toBeGreaterThan(1);
    }
  });
  it.each(Object.keys(ELENCO) as (keyof typeof ELENCO)[])("%s: os três da casa estão sempre, sem ninguém repetido", (motivo) => {
    for (let i = 0; i < 20; i++) {
      const nomes = montarPecas(motivo).flatMap((p) => (p.quem ? [p.quem] : []));
      for (const caras of DA_CASA) expect(nomes.filter((n) => caras.includes(n))).toHaveLength(1);
      expect(new Set(nomes).size).toBe(nomes.length);
    }
  });
  it("sem o desenho entra o rosto de reserva, e sem o de susto fica a cara de sempre", () => {
    const { container } = render(<Personagem nome="cubo" />);
    fireEvent.error(container.querySelector('[data-cara="susto"] img')!);
    expect(container.querySelectorAll("img")).toHaveLength(1);
    fireEvent.error(container.querySelector('[data-cara="normal"] img')!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".vx-rosto")).toBeTruthy();
  });
});

describe("as peças", () => {
  it.each(Object.keys(ELENCO) as (keyof typeof ELENCO)[])("%s: caem, ficam dentro e param", (motivo) => {
    const pecas = montarPecas(motivo), L = 1000, A = 600, corpos = pecas.map((p, i) => criarCorpo(p.l, p.a, L * (0.12 + 0.76 * ((i * 0.618) % 1)), -80 - i * 64, 0.1, p.redonda, p.topo));
    let antes = corpos.map(lugarDe), quadros = 0, parada = false;
    for (; quadros < 3000 && !parada; quadros++) {
      passo(corpos, L, A);
      if (quadros % 20 === 19) { const agora = corpos.map(lugarDe); parada = parou(antes, agora); antes = agora; }
    }
    expect(parada).toBe(true);
    for (const { x, y } of antes) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(L); expect(y).toBeGreaterThan(A / 2); expect(y).toBeLessThan(A); }
  });
  it("a que está na mão vai com ela, e a jogada cai de volta", () => {
    const c = criarCorpo(80, 80, 200, 560);
    for (let i = 0; i < 60; i++) passo([c], 1000, 600, { corpo: c, ponto: 0, x: 500, y: 200 });
    expect(Math.abs(lugarDe(c).x - 500)).toBeLessThan(80);
    expect(lugarDe(c).y).toBeLessThan(320);
    for (let i = 0; i < 400; i++) passo([c], 1000, 600);
    expect(lugarDe(c).y).toBeGreaterThan(540);
  });
});
