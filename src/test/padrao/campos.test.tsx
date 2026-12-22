// @vitest-environment jsdom
/** Os campos próprios do sistema: valor em dinheiro, arquivo e escolha em cartões. */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ toast }));
import { CampoDeValor } from "@/components/padrao/CampoDeValor";
import { EscolherArquivo } from "@/components/padrao/EscolherArquivo";
import { EscolhaEmCartoes } from "@/components/padrao/EscolhaEmCartoes";

beforeEach(() => toast.mockClear());
afterEach(cleanup);

function Tela({ inicial = null, moeda }: { inicial?: number | null; moeda?: string }) {
  const [v, setV] = useState<number | null>(inicial);
  return <><CampoDeValor aria-label="Valor" valor={v} onChange={setV} moeda={moeda} /><output>{String(v)}</output><button onClick={() => setV(75)}>Trocar</button></>;
}

describe("CampoDeValor", () => {
  const digitar = (texto: string) => {
    const campo = screen.getByLabelText<HTMLInputElement>("Valor");
    fireEvent.focus(campo);
    for (let i = 1; i <= texto.length; i++) fireEvent.change(campo, { target: { value: texto.slice(0, i) } });
    return campo;
  };

  it("a vírgula não some no meio de 1,5", () => {
    render(<Tela />);
    const campo = digitar("1,");
    expect(campo.value).toBe("1,");
    fireEvent.change(campo, { target: { value: "1,5" } });
    expect(screen.getByRole("status")).toHaveTextContent("1.5");
  });

  it.each([["1500", 1500], ["1.500", 1500], ["1.500,00", 1500], ["R$ 1.500,90", 1500.9]])("%s vale %d e aparece por extenso ao sair", (texto, valor) => {
    render(<Tela />);
    const campo = digitar(texto);
    fireEvent.blur(campo);
    expect(screen.getByRole("status")).toHaveTextContent(String(valor));
    expect(campo.value).toBe(valor === 1500 ? "1.500,00" : "1.500,90");
  });

  it("limpar deixa vazio, e não zero", () => {
    render(<Tela inicial={20} />);
    const campo = screen.getByLabelText<HTMLInputElement>("Valor");
    fireEvent.focus(campo);
    fireEvent.change(campo, { target: { value: "" } });
    fireEvent.blur(campo);
    expect(campo.value).toBe("");
    expect(screen.getByRole("status")).toHaveTextContent("null");
  });

  it("valor trocado de fora aparece, e o símbolo é o da moeda", () => {
    render(<Tela inicial={20} moeda="USD" />);
    expect(screen.getByText("US$")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Trocar"));
    expect(screen.getByLabelText<HTMLInputElement>("Valor").value).toBe("75,00");
  });
});

describe("EscolherArquivo", () => {
  const montar = (lendo = false) => {
    const onArquivo = vi.fn();
    const { container } = render(<EscolherArquivo aceita=".xlsx,.csv" dica="Até 5 MB" onArquivo={onArquivo} lendo={lendo} />);
    return { onArquivo, campo: container.querySelector<HTMLInputElement>("input[type=file]")!, alvo: screen.getByRole("button") };
  };
  const arquivo = (nome: string) => new File(["x"], nome);

  it("aceita o clicado e o solto em cima", () => {
    const { onArquivo, campo, alvo } = montar();
    fireEvent.change(campo, { target: { files: [arquivo("leads.csv")] } });
    fireEvent.drop(alvo, { dataTransfer: { files: [arquivo("LEADS.XLSX")] } });
    expect(onArquivo.mock.calls.map(([a]) => a.name)).toEqual(["leads.csv", "LEADS.XLSX"]);
  });

  it("formato recusado diz o que enviar; .xls explica que é o Excel antigo", () => {
    const { onArquivo, alvo } = montar();
    fireEvent.drop(alvo, { dataTransfer: { files: [arquivo("foto.png")] } });
    fireEvent.drop(alvo, { dataTransfer: { files: [arquivo("leads.xls")] } });
    expect(onArquivo).not.toHaveBeenCalled();
    expect(toast.mock.calls.map(([t]) => t.description)).toEqual(["Envie o arquivo como .xlsx ou .csv.", "É o formato antigo do Excel. Salve como .xlsx ou .csv."]);
  });

  it("lendo um, não recebe outro", () => {
    const { onArquivo, alvo } = montar(true);
    expect(alvo).toBeDisabled();
    fireEvent.drop(alvo, { dataTransfer: { files: [arquivo("leads.csv")] } });
    expect(onArquivo).not.toHaveBeenCalled();
  });
});

describe("EscolhaEmCartoes", () => {
  it("são rádios de verdade, com um marcado", () => {
    const onChange = vi.fn();
    render(<EscolhaEmCartoes rotulo="Resposta" valor="sim" onChange={onChange} opcoes={[{ valor: "sim", rotulo: "Aprovado" }, { valor: "nao", rotulo: "Recusado", descricao: "O cliente disse não" }]} />);
    expect(screen.getByRole("group", { name: "Resposta" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Aprovado" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: /Recusado/ }));
    expect(onChange).toHaveBeenCalledWith("nao");
  });
});
