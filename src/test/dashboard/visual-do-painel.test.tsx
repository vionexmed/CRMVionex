// @vitest-environment jsdom
/**
 * O painel: cada número aparece uma vez, diz contra o que se compara e não chama de zero o
 * que não se sabe.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { readFileSync } from "node:fs";
import { fontesDoPainel } from "./fontes-do-painel";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { IndicadorDeMetrica, type DadosDoPainel } from "@/components/dashboard/dados-do-painel";
import { GROUPS } from "@/components/dashboard/indicadores";
import { INDICADORES_COMERCIAIS } from "@/components/dashboard/VisaoComercial";
import { GraficoCanais, GraficoFunil, TabelaDePessoas } from "@/components/dashboard/SdrCharts";
import { AreaSeries } from "@/components/dashboard/svg/AreaSeries";
import type { MetricKey } from "@/hooks/useSdrMetrics";

const semComentarios = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const PAINEL = semComentarios(fontesDoPainel());

afterEach(cleanup);

const dados = (metricas: Partial<Record<MetricKey, { value: number | null; previous?: number | null }>>, extra: Partial<DadosDoPainel> = {}) => ({
  period: "this_month", comparacao: "anterior", metrics: metricas, carregando: false, pessoasAbordadas: null,
  rotulos: { comparacao: "1–22 nov" }, abrirLista: vi.fn(), ...extra,
}) as unknown as DadosDoPainel;

const mostrar = (chave: MetricKey, d: DadosDoPainel, props = {}) =>
  render(<MemoryRouter><IndicadorDeMetrica chave={chave} d={d} {...props} /></MemoryRouter>);

describe("o indicador", () => {
  it("zero é zero, e o que não se sabe é um traço", () => {
    mostrar("leadsRecebidos", dados({ leadsRecebidos: { value: 0, previous: 0 } }));
    expect(screen.getByText("0")).toBeInTheDocument();
    cleanup();
    mostrar("taxaResposta", dados({ taxaResposta: { value: null } }));
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("sem dados no período")).toBeInTheDocument();
  });

  it("a variação diz contra que dias, em pontos percentuais quando é taxa", () => {
    mostrar("leadsRecebidos", dados({ leadsRecebidos: { value: 30, previous: 20 } }));
    expect(screen.getByText("+50% vs. 1–22 nov")).toBeInTheDocument();
    cleanup();
    mostrar("taxaResposta", dados({ taxaResposta: { value: 40, previous: 50 } }));
    expect(screen.getByText("-10 p.p. vs. 1–22 nov")).toBeInTheDocument();
  });

  it("a fila do momento não se compara com período nenhum", () => {
    mostrar("aguardandoHumano", dados({ aguardandoHumano: { value: 7, previous: 3 } }));
    expect(screen.getByText("no momento")).toBeInTheDocument();
  });

  it("clicar abre quem está por trás do número", () => {
    const d = dados({ leadsRecebidos: { value: 3 } });
    mostrar("leadsRecebidos", d);
    fireEvent.click(screen.getByRole("button", { name: /Leads recebidos/ }));
    expect(d.abrirLista).toHaveBeenCalledWith("leadsRecebidos");
  });

  it("número sem destino não vira botão", () => {
    const { container } = mostrar("taxaEntrega", dados({ taxaEntrega: { value: 98 } }));
    expect(container.querySelector("button")).toBeNull();
  });
});

describe("o que o painel oferece", () => {
  const SQL = readFileSync("src/hooks/useSdrMetrics.ts", "utf8");

  it("só métrica que o banco mede, uma vez cada", () => {
    const chaves = GROUPS.flatMap((g) => g.tiles.map((t) => t.key));
    expect(new Set(chaves).size).toBe(chaves.length);
    for (const k of chaves) expect(SQL, k).toContain(`| "${k}"`);
    for (const k of INDICADORES_COMERCIAIS) expect(chaves).toContain(k);
  });

  it("toda métrica explica como é contada", () => {
    for (const t of GROUPS.flatMap((g) => g.tiles)) expect(t.hint, t.label).toBeTruthy();
  });

  it("os indicadores ficam numa superfície só, e o escolhido está marcado", () => {
    expect(PAINEL).toContain("<GradeDeIndicadores>");
    expect(PAINEL).toMatch(/selecionado=\{k === metrica\}/);
  });
});

describe("falhar não é estar vazio", () => {
  it.each([
    ["funil", (dados?: never[]) => <GraficoFunil dados={dados} carregando={false} />],
    ["canais", (dados?: never[]) => <GraficoCanais dados={dados} carregando={false} />],
    ["pessoas", (dados?: never[]) => <TabelaDePessoas dados={dados} carregando={false} />],
  ] as const)("%s: sem resposta diz que falhou; resposta vazia diz que não houve", (_nome, tela) => {
    render(tela(undefined));
    expect(screen.getByText("Não foi possível carregar.")).toBeInTheDocument();
    cleanup();
    render(tela([]));
    expect(screen.queryByText("Não foi possível carregar.")).toBeNull();
  });

  it("carregando não afirma nada", () => {
    const { container } = render(<GraficoCanais dados={undefined} carregando />);
    expect(container.textContent).not.toMatch(/Nenhum|carregar/);
  });
});

describe("por pessoa", () => {
  it("quem mais vendeu vem primeiro, quem não teve movimento não aparece, e nome repetido são duas linhas", () => {
    const p = (pessoa: string, leads: number, abordagens: number, reunioes: number, vendas: number) => ({ pessoa, leads, abordagens, reunioes, vendas });
    render(<TabelaDePessoas carregando={false} dados={[p("Ana", 8, 12, 2, 1), p("Bruno", 1, 1, 0, 3), p("Ana", 2, 0, 0, 0), p("Caio", 0, 0, 0, 0)]} />);
    const nomes = screen.getAllByRole("row").slice(1).map((l) => l.querySelector("td")!.textContent);
    expect(nomes.map((n) => n!.replace(/^[A-Z]{2}/, ""))).toEqual(["Bruno", "Ana", "Ana"]);
    expect(screen.getByRole("cell", { name: "12" })).toBeInTheDocument();
  });
});

describe("gráficos", () => {
  it("a etapa usa a escala de etapa, não a paleta por posição", () => {
    const src = semComentarios(readFileSync("src/components/dashboard/SdrCharts.tsx", "utf8"));
    expect(src).toMatch(/const COR_DA_ETAPA = \["bg-stage-1"/);
    expect(src).not.toContain("CHART_COLORS");
  });

  it("um dia só não desenha linha: diz quando o gráfico aparece", () => {
    render(<AreaSeries rotulos={["22"]} series={[{ nome: "Leads", cor: "red", pontos: [3] }]} />);
    expect(screen.getByText(/a partir do segundo dia/)).toBeInTheDocument();
  });
});
