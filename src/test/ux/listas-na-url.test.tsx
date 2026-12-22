// @vitest-environment jsdom
/**
 * Voltar para uma lista tem de devolvê-la como estava. Isso só acontece se busca, filtros,
 * ordem e página estiverem na URL, e se abrir e fechar uma ficha não bagunçar o histórico.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider, useLocation, useNavigate } from "react-router-dom";
import { vizinhasDe } from "@/components/crm/vizinhas";
import { LinkVoltar } from "@/components/layout/PageHeader";
import {
  paginaDaUrl, paginaParaUrl, useBuscaNaUrl, useFichaNaUrl, useOrdenacaoNaUrl, useParametrosDaUrl,
} from "@/hooks/useParametrosDaUrl";

afterEach(() => { cleanup(); vi.useRealTimers(); });

const FUTURO = { v7_relativeSplatPath: true } as const;
function montar(tela: JSX.Element, entradas: string[]) {
  const router = createMemoryRouter([{ path: "/lista", element: tela }, { path: "/outra", element: <Outra /> }], { initialEntries: entradas, future: FUTURO });
  render(<RouterProvider router={router} future={{ v7_startTransition: true }} />);
  return router;
}
const url = (r: ReturnType<typeof montar>) => r.state.location.pathname + r.state.location.search;

function Outra() {
  const { state } = useLocation();
  return <LinkVoltar para={(state as { voltar?: string } | null)?.voltar ?? "/lista"} rotulo="Lista" />;
}

function Lista() {
  const daUrl = useParametrosDaUrl();
  const { params, mudar } = daUrl;
  const busca = useBuscaNaUrl(params.get("q") ?? "", (q) => mudar({ q, pagina: null }));
  const { sortKey, sortDir, toggleSort } = useOrdenacaoNaUrl<"nome" | "data">(daUrl, ["nome", "data"], "data");
  const ficha = useFichaNaUrl();
  const navigate = useNavigate();
  return (
    <>
      <input aria-label="Busca" value={busca.texto} onChange={(e) => busca.setTexto(e.target.value)} />
      <output>{sortKey} {sortDir} {paginaDaUrl(params.get("pagina"))} {ficha.id ?? "sem ficha"}</output>
      <button onClick={() => { mudar({ tipo: "a" }); mudar({ porte: "b" }); }}>Dois filtros</button>
      <button onClick={() => mudar({ pagina: paginaParaUrl(2) })}>Página 3</button>
      <button onClick={() => toggleSort("nome")}>Nome</button>
      <button onClick={() => toggleSort("data")}>Data</button>
      <button onClick={() => ficha.abrir("1")}>Abrir 1</button>
      <button onClick={() => ficha.abrir("2")}>Abrir 2</button>
      <button onClick={ficha.fechar}>Fechar</button>
      <button onClick={() => navigate("/outra", { state: { voltar: window.name } })}>Sair</button>
    </>
  );
}
const clicar = async (nome: string) => { await act(async () => { fireEvent.click(screen.getByText(nome)); }); };

describe("filtros na URL", () => {
  it("duas mudanças no mesmo clique valem as duas", async () => {
    const r = montar(<Lista />, ["/lista"]);
    await clicar("Dois filtros");
    expect(url(r)).toBe("/lista?tipo=a&porte=b");
  });

  it("filtrar não empilha histórico: o Voltar sai da tela", async () => {
    const r = montar(<Lista />, ["/outra", "/lista"]);
    await clicar("Dois filtros");
    await act(async () => { await r.navigate(-1); });
    expect(url(r)).toBe("/outra");
  });

  it("a busca vai para a URL depois da digitação, e volta à primeira página", async () => {
    vi.useFakeTimers();
    const r = montar(<Lista />, ["/lista?pagina=3"]);
    fireEvent.change(screen.getByLabelText("Busca"), { target: { value: "ana" } });
    expect(url(r)).toBe("/lista?pagina=3");
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(url(r)).toBe("/lista?q=ana");
  });

  it("abrir um link com busca preenche o campo", () => {
    montar(<Lista />, ["/lista?q=clinica"]);
    expect(screen.getByLabelText("Busca")).toHaveValue("clinica");
  });

  it("a ordem padrão não suja a URL, e coluna inventada não quebra", async () => {
    const r = montar(<Lista />, ["/lista?ordem=inventada"]);
    expect(screen.getByRole("status")).toHaveTextContent("data desc");
    await clicar("Nome");
    expect(url(r)).toBe("/lista?ordem=nome");
    expect(screen.getByRole("status")).toHaveTextContent("nome asc");
    await clicar("Nome");
    expect(screen.getByRole("status")).toHaveTextContent("nome desc");
    await clicar("Data");
    expect(screen.getByRole("status")).toHaveTextContent("data asc");
  });

  it("a página da URL conta a partir de 1 e aguenta lixo", () => {
    expect([null, "1", "3", "0", "-4", "x"].map(paginaDaUrl)).toEqual([0, 0, 2, 0, 0, 0]);
    expect([0, 2].map(paginaParaUrl)).toEqual([null, "3"]);
  });
});

describe("ficha sobre a lista", () => {
  it("o Voltar fecha a ficha, e fechar no X não deixa a ficha no histórico", async () => {
    const r = montar(<Lista />, ["/outra", "/lista?q=ana"]);
    await clicar("Abrir 1");
    expect(url(r)).toBe("/lista?q=ana&id=1");
    await clicar("Fechar");
    expect(url(r)).toBe("/lista?q=ana");
    await act(async () => { await r.navigate(-1); });
    expect(url(r)).toBe("/outra");
  });

  it("passar de uma ficha para outra não empilha", async () => {
    const r = montar(<Lista />, ["/lista"]);
    await clicar("Abrir 1");
    await clicar("Abrir 2");
    await clicar("Fechar");
    expect(url(r)).toBe("/lista");
  });

  it("ficha aberta por link fecha na lista, e não na página anterior", async () => {
    const r = montar(<Lista />, ["/outra", "/lista?id=1"]);
    await clicar("Fechar");
    expect(url(r)).toBe("/lista");
  });

  it("as vizinhas seguem a ordem da tela, sem passar das pontas", () => {
    const abrir = vi.fn();
    const meio = vizinhasDe(["a", "b", "c"], "b", abrir)!;
    meio.anterior!(); meio.proxima!();
    expect(abrir.mock.calls).toEqual([["a"], ["c"]]);
    expect(vizinhasDe(["a", "b"], "a", abrir)!.anterior).toBeUndefined();
    expect(vizinhasDe(["a", "b"], "b", abrir)!.proxima).toBeUndefined();
    expect(vizinhasDe(["a", "b"], "z", abrir)).toBeUndefined();
  });
});

describe("link de voltar", () => {
  it("aberto por link, leva ao endereço da lista", async () => {
    const r = montar(<Lista />, ["/outra"]);
    await clicar("Lista");
    expect(url(r)).toBe("/lista");
    expect(r.state.historyAction).toBe("PUSH");
  });
});
