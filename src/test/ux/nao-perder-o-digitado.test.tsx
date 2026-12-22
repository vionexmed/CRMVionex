// @vitest-environment jsdom
/** Esc, clique fora, X e "Cancelar" não podem jogar fora o que a pessoa escreveu sem perguntar. */
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { impressaoDoRascunho, useFechamento, useRascunho } from "@/hooks/useRascunho";
import { guardarRascunho, lerRascunho, limparRascunhos } from "@/lib/rascunhos";

afterEach(() => cleanup());

function Formulario({ onFechar, ocupado = false }: { onFechar: () => void; ocupado?: boolean }) {
  const fechamento = useFechamento(onFechar);
  const [nome, setNome] = useState("Ana");
  useRascunho(fechamento, { nome }, { ocupado });
  return (
    <>
      <input aria-label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
      <button onClick={() => fechamento.fechar()}>Fechar</button>
      {fechamento.pergunta}
    </>
  );
}
const digitar = (v: string) => fireEvent.change(screen.getByLabelText("Nome"), { target: { value: v } });

describe("descartar", () => {
  it("sem mudança, fecha direto", () => {
    const onFechar = vi.fn();
    render(<Formulario onFechar={onFechar} />);
    fireEvent.click(screen.getByText("Fechar"));
    expect(onFechar).toHaveBeenCalledOnce();
  });

  it("digitar e desfazer a digitação não é mudança", () => {
    const onFechar = vi.fn();
    render(<Formulario onFechar={onFechar} />);
    digitar("Ana Paula"); digitar("Ana");
    fireEvent.click(screen.getByText("Fechar"));
    expect(onFechar).toHaveBeenCalledOnce();
  });

  it("com mudança, pergunta; continuar mantém o texto e descartar fecha", async () => {
    const onFechar = vi.fn();
    render(<Formulario onFechar={onFechar} />);
    digitar("Ana Paula");
    fireEvent.click(screen.getByText("Fechar"));
    expect(onFechar).not.toHaveBeenCalled();
    const pergunta = await screen.findByRole("dialog");
    fireEvent.click([...pergunta.querySelectorAll("button")].find((b) => /continuar/i.test(b.textContent ?? ""))!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByLabelText("Nome")).toHaveValue("Ana Paula");
    fireEvent.click(screen.getByText("Fechar"));
    fireEvent.click([...(await screen.findByRole("dialog")).querySelectorAll("button")].find((b) => /descartar/i.test(b.textContent ?? ""))!);
    expect(onFechar).toHaveBeenCalledOnce();
  });

  it("enquanto grava, não fecha", () => {
    const onFechar = vi.fn();
    render(<Formulario onFechar={onFechar} ocupado />);
    fireEvent.click(screen.getByText("Fechar"));
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("vazio, nulo e ausente contam como iguais", () => {
    expect(impressaoDoRascunho({ a: "", b: null, c: 1 })).toBe(impressaoDoRascunho({ c: 1 }));
  });

  it.each([
    "src/components/negocios/FormularioDeNegocio.tsx", "src/components/atividades/FormularioDeAtividade.tsx",
    "src/components/crm/ContactCreateModal.tsx", "src/components/crm/CompanyCreateModal.tsx",
    "src/components/crm/EmailComposeModal.tsx", "src/components/crm/ContactDrawer.tsx", "src/components/crm/CompanyDrawer.tsx",
    "src/components/orcamentos/ConstrutorDeOrcamento.tsx", "src/components/orcamentos/ModelosDeOrcamento.tsx",
    "src/components/produtos/FormularioDeProduto.tsx",
  ])("%s usa a proteção", (arquivo) => {
    const src = readFileSync(arquivo, "utf8");
    expect(src).toMatch(/useFechamento\(/);
    expect(src).toMatch(/useRascunho\(/);
    expect(src).toMatch(/\.pergunta\}/);
  });
});

describe("rascunhos guardados", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("volta como foi deixado, e `null` apaga", () => {
    guardarRascunho("negocio:1", { texto: "Ligar" });
    expect(lerRascunho("negocio:1", null)).toEqual({ texto: "Ligar" });
    guardarRascunho("negocio:1", null);
    expect(lerRascunho("negocio:1", "vazio")).toBe("vazio");
  });

  it("texto corrompido não derruba a tela", () => {
    window.sessionStorage.setItem("vx:rascunho:x", "{");
    expect(lerRascunho("x", "")).toBe("");
  });

  it("sair da conta apaga os rascunhos, e só eles", () => {
    guardarRascunho("atendimento:u1", { c1: "Olá" });
    window.sessionStorage.setItem("outra", "1");
    limparRascunhos();
    expect(lerRascunho("atendimento:u1", null)).toBeNull();
    expect(window.sessionStorage.getItem("outra")).toBe("1");
    expect(readFileSync("src/contexts/AuthContext.tsx", "utf8")).toMatch(/limparRascunhos\(\)/);
  });
});
