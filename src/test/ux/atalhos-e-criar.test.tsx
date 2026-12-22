// @vitest-environment jsdom
/** Atalhos e "Novo": criar de qualquer tela, sem roubar tecla de quem está escrevendo. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { ligarAtalhosDeUmaTecla, LETRA_DA_PAGINA } from "@/components/atalhos/atalhos";
import { useAtalhos } from "@/components/atalhos/useAtalhos";
import { ContextoDeCriar, O_QUE_CRIAR } from "@/components/criar/criar";
import { MenuNovo } from "@/components/criar/MenuNovo";
import { NAV_SECTIONS } from "@/components/layout/navegacao";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PAGINAS } from "@/paginas";
import { readFileSync } from "node:fs";

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

function Casca({ onAjuda }: { onAjuda: () => void }) {
  useAtalhos({ ligado: true, onAjuda });
  return <><output>{useLocation().pathname}</output><input aria-label="Campo" /><MenuNovo /></>;
}
function montar() {
  const criar = vi.fn(), onAjuda = vi.fn();
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TooltipProvider><ContextoDeCriar.Provider value={criar}><Casca onAjuda={onAjuda} /></ContextoDeCriar.Provider></TooltipProvider>
    </MemoryRouter>,
  );
  return { criar, onAjuda };
}
const tecla = (key: string, alvo: Element = document.body) => fireEvent.keyDown(alvo, { key });

describe("atalhos", () => {
  it("toda página da lateral tem letra, e nenhuma letra se repete", () => {
    for (const { path } of NAV_SECTIONS.flatMap((s) => s.items)) expect(LETRA_DA_PAGINA, path).toHaveProperty([path]);
    const letras = Object.values(LETRA_DA_PAGINA);
    expect(new Set(letras).size).toBe(letras.length);
  });

  it("G e a letra vão para a página", () => {
    montar();
    tecla("g"); tecla("n");
    expect(screen.getByRole("status")).toHaveTextContent("/deals");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("N abre o Novo, com tudo o que se cria no CRM", async () => {
    const { criar } = montar();
    tecla("n");
    const itens = await screen.findAllByRole("menuitem");
    expect(itens.map((i) => i.textContent)).toEqual(O_QUE_CRIAR.map((o) => o.rotulo));
    fireEvent.click(itens[2]);
    expect(criar).toHaveBeenCalledWith({ tipo: "negocio" });
  });

  it("? mostra a lista", () => {
    const { onAjuda } = montar();
    tecla("?");
    expect(onAjuda).toHaveBeenCalledOnce();
  });

  it("escrevendo num campo, as teclas são do texto", () => {
    const { onAjuda } = montar();
    const campo = screen.getByLabelText("Campo");
    tecla("g", campo); tecla("c", campo); tecla("?", campo); tecla("n", campo);
    expect(screen.getByRole("status")).toHaveTextContent("/");
    expect(onAjuda).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("dá para desligar os de uma tecla só", () => {
    const { onAjuda } = montar();
    ligarAtalhosDeUmaTecla(false);
    tecla("?");
    expect(onAjuda).not.toHaveBeenCalled();
  });
});

describe("páginas adiantadas", () => {
  it("o App monta as rotas com as mesmas fábricas que a casca adianta", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    for (const nome of Object.keys(PAGINAS)) expect(app, nome).toContain(`lazyChunk(PAGINAS.${nome})`);
  });
});
