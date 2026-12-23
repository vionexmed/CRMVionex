// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
import { AreaDaPagina } from "@/components/esqueletos/AreaDaPagina";
import { Skeleton } from "@/components/ui/skeleton";
import { chaveDaFoto, fotografar, guardarFoto, lerFoto, limparFotos, Tipo } from "@/lib/foto-da-tela";

const caixa = () => ({ left: 10, top: 10, right: 210, bottom: 30, width: 200, height: 20, x: 10, y: 10, toJSON() {} }) as DOMRect;
beforeEach(() => {
  localStorage.clear();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(caixa);
  Range.prototype.getClientRects = () => [caixa()] as unknown as DOMRectList;
});
afterEach(() => { vi.restoreAllMocks(); });

const foto = (html: string) => {
  const raiz = document.createElement("div");
  raiz.innerHTML = html;
  document.body.append(raiz);
  const f = fotografar(raiz);
  raiz.remove();
  return f;
};
const textos = (html: string) => foto(html).nos.filter((n) => n[0] === Tipo.Texto).map((n) => n[6]);

describe("a foto da tela", () => {
  it("não guarda conteúdo: nome, e-mail e valor viram barras", () => {
    const f = foto("<div><p style=\"font-size:14px\">Ana Souza</p><p style=\"font-size:12px\">ana@exemplo.com</p><strong>R$ 1.200</strong></div>");
    expect(JSON.stringify(f)).not.toMatch(/Ana|exemplo|1\.200/);
    expect(f.nos.some((n) => n[0] === Tipo.Bloco)).toBe(true);
  });

  it("guarda o que é fixo da tela, sem algarismos", () => {
    expect(textos("<h2>Receita por mês</h2>")).toEqual(["Receita por mês"]);
    expect(textos("<div data-fiel><button>Filtros</button><span>861 resultados</span></div>")).toEqual(["Filtros"]);
  });

  it("título que é dado vira barra, e tudo dentro dele também", () => {
    expect(textos("<h1 data-traco>Contrato da Ana</h1>")).toEqual([]);
    expect(textos("<div data-traco><h2>Ana Souza</h2></div>")).toEqual([]);
    expect(textos("<div data-traco><ul><li>Ana Souza</li></ul></div>")).toEqual([]);
    // O que está escrito mais perto manda, nos dois sentidos.
    expect(textos("<div data-traco><div data-fiel><b>Todas as conversas</b></div><p>Ana Souza</p></div>")).toEqual(["Todas as conversas"]);
    expect(textos("<div data-fiel><b>Etapas</b><p data-traco>Ana Souza</p></div>")).toEqual(["Etapas"]);
  });

  it("cada visão tem a sua, e a ficha de um negócio vale para todos", () => {
    expect(chaveDaFoto("/deals", "?visao=list")).not.toBe(chaveDaFoto("/deals", ""));
    expect(chaveDaFoto("/deals/6f9619ff-8b86-4011-b42d-00c04fc964ff", "")).toBe("/deals/:id?,,");
  });

  it("some ao sair da conta", () => {
    guardarFoto("/contacts?,,", foto("<h2>Contatos</h2>"));
    expect(lerFoto("/contacts?,,")).not.toBeNull();
    limparFotos();
    expect(lerFoto("/contacts?,,")).toBeNull();
    expect(readFileSync("src/contexts/AuthContext.tsx", "utf8")).toContain("limparFotos()");
  });
});

describe("a área da página", () => {
  const tela = (conteudo: React.ReactNode) => (
    <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={["/contacts"]}><AreaDaPagina>{conteudo}</AreaDaPagina></MemoryRouter></QueryClientProvider>
  );

  it("mostra a foto enquanto há espera, com a página já clicável por baixo, e abre inteira no fim", async () => {
    guardarFoto("/contacts?,,", foto("<h2>Nome</h2>"));
    const clicou = vi.fn();
    const { rerender } = render(tela(<><button onClick={clicou}>Novo contato</button><Skeleton /></>));
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("aria-busy", "true");
    expect(document.querySelector('[aria-hidden="true"].pointer-events-none')).toHaveTextContent("Nome");
    fireEvent.click(screen.getByRole("button", { name: "Novo contato" }));
    expect(clicou).toHaveBeenCalledOnce();
    await act(async () => { rerender(tela(<button>Novo contato</button>)); });
    await waitFor(() => expect(main).not.toHaveAttribute("aria-busy"));
    expect(document.querySelector('[aria-hidden="true"].pointer-events-none')).toBeNull();
  });

  it("foto de uma versão anterior só vale até o ensaio, e a primeira visita não fica sem desenho", async () => {
    guardarFoto("/contacts?,,", foto("<h2>Coluna antiga</h2>"));
    const guardada = Object.keys(localStorage).find((k) => k.includes("/contacts"))!;
    localStorage.setItem(guardada, JSON.stringify({ ...JSON.parse(localStorage.getItem(guardada)!) as object, versao: "outra" }));
    const pagina = <><h2>Coluna nova</h2><Skeleton /></>;
    render(<div data-casca>{tela(pagina)}</div>);
    await waitFor(() => expect(document.querySelector("[data-fora-da-foto]")).toHaveTextContent("Coluna nova"));
    expect(document.querySelector("[data-fora-da-foto]")).not.toHaveTextContent("Coluna antiga");
    // Fotografada, a página ensaiada sai: só a de verdade fica montada.
    expect(document.querySelector(".vx-ensaio")).toBeNull();
  });

  it("com os dados já em mãos não mostra espera nenhuma", () => {
    render(tela(<p>pronto</p>));
    expect(screen.getByRole("main")).not.toHaveAttribute("aria-busy");
  });
});
