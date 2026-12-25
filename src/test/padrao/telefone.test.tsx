// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { isValidPhone, PhoneInput } from "@/components/ui/phone-input";

let guardado = "", valido = false;
function Ficha({ inicial = "" }: { inicial?: string }) {
  const [v, setV] = useState(inicial);
  return <PhoneInput aria-label="Telefone" value={v} onChange={(n, ok) => { guardado = n; valido = ok; setV(n); }} />;
}
const campo = () => screen.getByLabelText<HTMLInputElement>("Telefone");
/** Tecla por tecla, como uma pessoa. */
const digitar = (s: string) => { for (const c of s) fireEvent.change(campo(), { target: { value: campo().value + c } }); };

describe("campo de telefone", () => {
  it("DDD e número, sem o código do país, é do Brasil", () => {
    render(<Ficha />);
    digitar("11987650001");
    expect(campo().value).toBe("(11) 98765-0001");
    expect([guardado, valido]).toEqual(["+5511987650001", true]);
  });
  it.each([["5511987650001"], ["+5511987650001"], ["011987650001"], ["(11) 98765-0001"]])("%s dá no mesmo número", (escrito) => {
    render(<Ficha />);
    digitar(escrito);
    expect([guardado, valido]).toEqual(["+5511987650001", true]);
  });
  it("colado do WhatsApp", () => {
    render(<Ficha />);
    fireEvent.change(campo(), { target: { value: "+55 21 98765-0003" } });
    expect([campo().value, guardado]).toEqual(["(21) 98765-0003", "+5521987650003"]);
  });
  it("DDD 55 não vira código do país", () => {
    render(<Ficha />);
    digitar("55999123456");
    expect([campo().value, guardado, valido]).toEqual(["(55) 99912-3456", "+5555999123456", true]);
  });
  it("número de fora continua com o país", () => {
    render(<Ficha />);
    digitar("+14155552671");
    expect([campo().value, guardado, valido]).toEqual(["+1 415 555 2671", "+14155552671", true]);
  });
  it("sem DDD não passa", () => {
    render(<Ficha />);
    digitar("987650001");
    expect(valido).toBe(false);
  });
  it("apagar tudo deixa vazio, e não um código sozinho", () => {
    render(<Ficha inicial="+5511987650001" />);
    expect(campo().value).toBe("(11) 98765-0001");
    for (let i = 0; i < 15 && campo().value; i++) fireEvent.change(campo(), { target: { value: campo().value.slice(0, -1) } });
    expect(campo().value).toBe("");
    expect(guardado).toBe("");
  });
  it("corrigir o meio não joga o cursor para o fim", () => {
    render(<Ficha inicial="+5511987650001" />);
    const c = campo();
    c.focus();
    // "(11) 9|8765-0001" com um dígito trocado no começo: o cursor fica depois dele.
    c.setSelectionRange(6, 6);
    fireEvent.change(c, { target: { value: "(11) 8765-0001", selectionStart: 5, selectionEnd: 5 } });
    expect(c.selectionStart).toBeLessThan(6);
  });
  it("isValidPhone lê o que foi guardado", () => {
    expect(isValidPhone("+5511987650001")).toBe(true);
    expect(isValidPhone("+55119")).toBe(false);
    expect(isValidPhone("")).toBe(false);
  });
});
