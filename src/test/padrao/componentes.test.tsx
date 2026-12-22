// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";

import {
  AbasSegmentadas,
  BarraDeFerramentas,
  CelulaDeNome,
  SeletorDePeriodo,
  SeletorTracejado,
  TabelaDeCartoes,
  textoDeNegocios,
} from "@/components/padrao";

function Caso() {
  const [v, setV] = useState("a");
  return (
    <AbasSegmentadas
      rotulo="Visão"
      valor={v}
      onChange={setV}
      abas={[
        { valor: "a", rotulo: "Negócios" },
        { valor: "b", rotulo: "Atividades" },
      ]}
    />
  );
}

describe("BarraDeFerramentas", () => {
  it("concorda singular e plural no contador", () => {
    const { rerender } = render(<BarraDeFerramentas contador={1} />);
    expect(screen.getByText("1 resultado")).toBeInTheDocument();
    rerender(<BarraDeFerramentas contador={0} />);
    expect(screen.getByText("0 resultados")).toBeInTheDocument();
    rerender(<BarraDeFerramentas contador={12} />);
    expect(screen.getByText("12 resultados")).toBeInTheDocument();
  });

  it("busca é controlada", () => {
    const onChange = vi.fn();
    render(<BarraDeFerramentas busca={{ valor: "", onChange }} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Pesquisar" }), { target: { value: "ana" } });
    expect(onChange).toHaveBeenCalledWith("ana");
  });
});

describe("SeletorTracejado", () => {
  it("abre o menu e troca o valor", () => {
    const onChange = vi.fn();
    render(
      <SeletorTracejado
        rotulo="Visões"
        valor="todas"
        onChange={onChange}
        opcoes={[
          { valor: "todas", rotulo: "Todas" },
          { valor: "minhas", rotulo: "Minhas" },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Visões/ }));
    expect(screen.getByRole("option", { name: "Todas" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("option", { name: "Minhas" }));
    expect(onChange).toHaveBeenCalledWith("minhas");
  });
});

describe("AbasSegmentadas", () => {
  it("marca a ativa e navega por setas", () => {
    render(<Caso />);
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    const [a, b] = screen.getAllByRole("tab");
    expect(a).toHaveAttribute("aria-selected", "true");
    expect(b).toHaveAttribute("aria-selected", "false");
    fireEvent.keyDown(a, { key: "ArrowRight" });
    expect(b).toHaveAttribute("aria-selected", "true");
    expect(b).toHaveFocus();
    fireEvent.keyDown(b, { key: "ArrowRight" });
    expect(a).toHaveAttribute("aria-selected", "true");
  });
});

describe("TabelaDeCartoes", () => {
  it("rola dentro do contêiner e a linha é selecionável", () => {
    const onClick = vi.fn();
    const onSel = vi.fn();
    const { container } = render(
      <TabelaDeCartoes colunas="2fr 1fr" comCheckbox larguraMinima={700}>
        <TabelaDeCartoes.Cabecalho rotulos={["Nome", "Tipo"]} />
        <TabelaDeCartoes.Linha onClick={onClick} onSelecionadaChange={onSel}>
          <span>Ana</span>
          <span>Pessoa</span>
        </TabelaDeCartoes.Linha>
      </TabelaDeCartoes>,
    );
    const raiz = container.querySelector("[data-tabela-de-cartoes]") as HTMLElement;
    expect(raiz.className).toContain("overflow-x-auto");
    expect(screen.getByRole("table")).toHaveStyle({ minWidth: "700px" });

    const linhas = screen.getAllByRole("row");
    expect(linhas[1]).toHaveStyle({ gridTemplateColumns: "2.5rem 2fr 1fr" });
    fireEvent.click(screen.getByText("Ana"));
    expect(onClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("checkbox", { name: "Selecionar linha" }));
    expect(onSel).toHaveBeenCalledWith(true);
    expect(onClick).toHaveBeenCalledTimes(1); // checkbox não aciona a linha
  });

  it("marca a linha selecionada", () => {
    render(
      <TabelaDeCartoes colunas="1fr">
        <TabelaDeCartoes.Linha selecionada onClick={() => {}}>
          <span>x</span>
        </TabelaDeCartoes.Linha>
      </TabelaDeCartoes>,
    );
    expect(screen.getByRole("row")).toHaveAttribute("aria-selected", "true");
  });
});

describe("SeletorDePeriodo", () => {
  const opcoes = [{ valor: "mes", rotulo: "Este mês" }, { valor: "ano", rotulo: "Este ano" }] as const;

  it("o botão diz o período e os dias, e escolher fecha a lista", () => {
    const onChange = vi.fn();
    render(<SeletorDePeriodo rotulo="Período" valor="mes" opcoes={opcoes} intervalo="1–22 dez" onChange={onChange} />);
    const botao = screen.getByRole("button", { name: "Período: Este mês, 1–22 dez" });
    fireEvent.click(botao);
    expect(screen.getByRole("button", { name: "Este mês" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Este ano" }));
    expect(onChange).toHaveBeenCalledWith("ano");
    expect(screen.queryByRole("button", { name: "Este ano" })).toBeNull();
  });

  it("datas livres só valem no Aplicar, e invertidas não passam", () => {
    const onAplicar = vi.fn();
    render(<SeletorDePeriodo rotulo="Período" valor="mes" opcoes={opcoes} onChange={() => {}} datas={{ ativas: false, de: "2026-12-01", ate: "2026-12-22", onAplicar }} />);
    fireEvent.click(screen.getByRole("button", { name: /^Período/ }));
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-12-30" } });
    expect(screen.getByRole("alert")).toHaveTextContent("A data final vem antes da inicial.");
    expect(screen.getByRole("button", { name: "Aplicar datas" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-12-10" } });
    expect(onAplicar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar datas" }));
    expect(onAplicar).toHaveBeenCalledWith("2026-12-10", "2026-12-22");
  });
});

describe("CelulaDeNome", () => {
  it("renderiza inicial e o mesmo estilo em duas montagens", () => {
    const a = render(<CelulaDeNome nome="Referência" apoio="Ticket médio" />);
    const el1 = a.container.querySelector("[data-avatar]") as HTMLElement;
    expect(el1).toHaveTextContent("R");
    const bg = el1.style.backgroundColor;
    a.unmount();
    const b = render(<CelulaDeNome nome="Referência" />);
    expect((b.container.querySelector("[data-avatar]") as HTMLElement).style.backgroundColor).toBe(bg);
  });
});

describe("ColunaKanban", () => {
  it("texto de negócios", () => {
    expect(textoDeNegocios(0)).toBe("Nenhum negócio");
    expect(textoDeNegocios(1)).toBe("1 negócio");
    expect(textoDeNegocios(3)).toBe("3 negócios");
  });
});
