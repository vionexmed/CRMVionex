// @vitest-environment jsdom
/** A ficha ao lado da lista: a página continua em uso, e nada do que se digita some por isso. */
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { JanelaDaFicha } from "@/components/crm/JanelaDaFicha";
import { ContextoDoLado } from "@/components/crm/lado";
import { SheetTitle } from "@/components/ui/sheet";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import { comLicenca, ocuparOLado } from "@/lib/ficha-aberta";

const original = window.matchMedia;
const telaDe = (largura: number) => {
  window.matchMedia = ((q: string) => ({ ...original(q), matches: largura >= Number(/min-width: (\d+)px/.exec(q)?.[1] ?? 0) })) as typeof window.matchMedia;
};
beforeEach(() => telaDe(1440));
afterEach(() => { cleanup(); window.matchMedia = original; });

function Campo({ fechamento, inicial }: { fechamento: Fechamento; inicial: string }) {
  const [nome, setNome] = useState(inicial);
  useRascunho(fechamento, { nome });
  return <><SheetTitle>{inicial}</SheetTitle><input aria-label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} /></>;
}
function Tela({ onSair = () => {} }: { onSair?: () => void }) {
  const [lado, setLado] = useState<HTMLElement | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const fechamento = useFechamento(() => setAberto(null));
  return (
    <ContextoDoLado.Provider value={lado}>
      {["Ana", "Bia"].map((n) => <button key={n} onClick={() => comLicenca(() => setAberto(n))}>abrir {n}</button>)}
      <a href="#x" onClick={(e) => { e.preventDefault(); onSair(); }}>Empresas</a>
      <div ref={setLado} data-testid="lado" />
      <JanelaDaFicha aberta={!!aberto} registro={aberto ?? undefined} onFechar={() => setAberto(null)} fechamento={fechamento}>
        {aberto && <Campo key={aberto} inicial={aberto} fechamento={fechamento} />}
      </JanelaDaFicha>
      {fechamento.pergunta}
    </ContextoDoLado.Provider>
  );
}
const abrir = (n: string) => fireEvent.click(screen.getByText(`abrir ${n}`));
const botao = async (nome: RegExp) => [...(await screen.findByRole("dialog")).querySelectorAll("button")].find((b) => nome.test(b.textContent ?? ""))!;

describe("onde a ficha abre", () => {
  it("em tela larga, encaixada e sem véu, e a lista troca o registro", () => {
    render(<Tela />);
    abrir("Ana");
    expect(screen.getByTestId("lado")).toContainElement(screen.getByLabelText("Nome"));
    expect(document.querySelector(".vx-overlay")).toBeNull();
    abrir("Bia");
    expect(screen.getByLabelText("Nome")).toHaveValue("Bia");
  });
  it("em tela menor, por cima, com véu", () => {
    telaDe(1100);
    render(<Tela />);
    abrir("Ana");
    expect(screen.getByTestId("lado")).toBeEmptyDOMElement();
    expect(document.querySelector(".vx-overlay")).not.toBeNull();
  });
  it("Esc fecha", async () => {
    render(<Tela />);
    abrir("Ana");
    fireEvent.keyDown(screen.getByLabelText("Nome"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByLabelText("Nome")).toBeNull());
  });
});

describe("com algo digitado", () => {
  const digitar = () => { abrir("Ana"); fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Ana Paula" } }); };
  it("abrir outra pergunta; continuar mantém, descartar troca", async () => {
    render(<Tela />);
    digitar();
    abrir("Bia");
    fireEvent.click(await botao(/continuar/i));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Nome")).toHaveValue("Ana Paula");
    abrir("Bia");
    fireEvent.click(await botao(/descartar/i));
    await waitFor(() => expect(screen.getByLabelText("Nome")).toHaveValue("Bia"));
  });
  it("um link da página também espera a resposta", async () => {
    const onSair = vi.fn();
    render(<Tela onSair={onSair} />);
    digitar();
    fireEvent.click(screen.getByText("Empresas"));
    expect(onSair).not.toHaveBeenCalled();
    fireEvent.click(await botao(/descartar/i));
    expect(onSair).toHaveBeenCalledOnce();
  });
});

describe("cabe uma ficha ao lado", () => {
  it("a que chega fecha a anterior, e sair não desocupa a nova", () => {
    const primeira = vi.fn(), segunda = vi.fn();
    const sairDaPrimeira = ocuparOLado(primeira);
    const sairDaSegunda = ocuparOLado(segunda);
    expect(primeira).toHaveBeenCalledOnce();
    act(() => sairDaPrimeira());
    const ir = vi.fn();
    comLicenca(ir);
    expect(segunda).toHaveBeenCalledWith(ir);
    sairDaSegunda();
    comLicenca(ir);
    expect(ir).toHaveBeenCalledOnce();
  });
  it("as três fichas usam a mesma janela", () => {
    for (const f of ["crm/ContactDrawer", "crm/CompanyDrawer", "orcamentos/PainelDeOrcamento"]) {
      const codigo = readFileSync(`src/components/${f}.tsx`, "utf8");
      expect(codigo, f).toContain("<JanelaDaFicha");
      expect(codigo, f).not.toContain("<SheetContent");
    }
  });
});
