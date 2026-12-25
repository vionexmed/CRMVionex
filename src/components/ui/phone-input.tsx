import * as React from "react";
import { AsYouType, parsePhoneNumberFromString, type PhoneNumber } from "libphonenumber-js";
import { Input } from "@/components/ui/input";

export interface PhoneInputProps extends Omit<React.ComponentProps<"input">, "onChange" | "value"> {
  /** Guardado com o país: "+5511987654321". */
  value?: string;
  onChange?: (completo: string, valido: boolean) => void;
}

const DDI = "+55";
const digitos = (s: string) => s.replace(/\D/g, "");
/** Do Brasil, só com DDD: a biblioteca aceita nove dígitos, e o WhatsApp não entrega. */
const certo = (n?: PhoneNumber) => !!n?.isValid() && (n.countryCallingCode !== "55" || n.nationalNumber.length >= 10);
/** Número do Brasil aparece como se escreve aqui, "(11) 98765-4321"; o de fora mostra o país. */
const nacional = (s: string) => new AsYouType("BR").input(digitos(s));
const mostrar = (valor: string) =>
  !digitos(valor) ? "" : valor.startsWith(DDI) ? nacional(valor.slice(DDI.length)) : valor.startsWith("+") ? new AsYouType().input(valor) : ler(valor).texto;

function ler(escrito: string): { texto: string; completo: string; valido: boolean } {
  const deFora = escrito.trimStart().startsWith("+"), d = digitos(escrito);
  if (!d) return { texto: deFora ? "+" : "", completo: "", valido: false };
  const numero = deFora ? parsePhoneNumberFromString("+" + d) : parsePhoneNumberFromString(d, "BR");
  const valido = certo(numero);
  return {
    texto: valido && numero?.country === "BR" ? numero.formatNational() : deFora ? new AsYouType().input("+" + d) : nacional(d),
    completo: valido && numero ? numero.number : (deFora ? "+" : DDI) + d,
    valido,
  };
}

/** Depois de formatar, o cursor volta para junto do mesmo dígito: corrigir o meio do número não o joga para o fim. */
function lugarDoCursor(texto: string, digitosAntes: number): number {
  for (let i = 0, vistos = 0; i < texto.length; i++) if (/[\d+]/.test(texto[i]) && ++vistos === digitosAntes) return i + 1;
  return digitosAntes ? texto.length : 0;
}

/** Telefone com DDD. Sem o código do país, é do Brasil; quem é de fora começa com "+". */
export const PhoneInput = React.forwardRef<HTMLInputElement, PhoneInputProps>(({ value = "", onChange, ...props }, ref) => {
  const [texto, setTexto] = React.useState(() => mostrar(value));
  const ultimo = React.useRef(value);
  const cursor = React.useRef<{ campo: HTMLInputElement; em: number } | null>(null);

  // Só o valor que veio de fora redesenha o campo: o que a pessoa acabou de escrever já está nele.
  React.useEffect(() => {
    if (value === ultimo.current) return;
    ultimo.current = value;
    setTexto(mostrar(value));
  }, [value]);
  React.useLayoutEffect(() => {
    const c = cursor.current;
    cursor.current = null;
    if (c && document.activeElement === c.campo) c.campo.setSelectionRange(c.em, c.em);
  }, [texto]);

  return (
    <Input
      ref={ref} type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-0000" {...props}
      value={texto}
      onChange={(e) => {
        const campo = e.target, fim = campo.selectionStart ?? campo.value.length;
        let antes = campo.value.slice(0, fim);
        const depois = campo.value.slice(fim);
        // Apagar um parêntese ou traço apaga o dígito ao lado: o sinal voltaria sozinho, e a tecla pareceria quebrada.
        if (campo.value.length < texto.length && digitos(campo.value) === digitos(texto)) antes = antes.replace(/\d(?=\D*$)/, "");
        const novo = ler(antes + depois);
        if (depois) cursor.current = { campo, em: lugarDoCursor(novo.texto, antes.replace(/[^\d+]/g, "").length) };
        ultimo.current = novo.completo;
        setTexto(novo.texto);
        onChange?.(novo.completo, novo.valido);
      }}
    />
  );
});
PhoneInput.displayName = "PhoneInput";

export function isValidPhone(value: string | null | undefined): boolean {
  return !!value && certo(parsePhoneNumberFromString(value));
}
