// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import { CORES_DE_DESTAQUE, rampaDaCor } from "@/lib/cores-de-destaque";
import { lerTokens, resolver } from "./tokens";

const { claro, escuro } = lerTokens(readFileSync("src/index.css", "utf8"));
function luminance(hsl: string) {
  const [h, saturation, lightness] = hsl.match(/[\d.]+/g)!.map(Number);
  const s = saturation / 100, l = lightness / 100;
  const a = s * Math.min(l, 1 - l);
  const channels = [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    const channel = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
/** De empresa: vivas, claras, quase pretas, cinza e o amarelo, que é o pior caso. */
const DE_EMPRESA = ["#ff6600", "#ffd400", "#c4ff00", "#00e5ff", "#ff0033", "#0a1e3d", "#7a7a7a", "#ffffff", "#000000", "#6b2fb3"];
const CORES = [...CORES_DE_DESTAQUE.map((c) => c.value), ...DE_EMPRESA];
function Controls() {
  const { setTheme, setAccentColor, setCorDaEmpresa } = useTheme();
  return <>
    <button onClick={() => setTheme("dark")}>Escuro</button>
    {CORES.map((color) =>
      <button key={color} onClick={() => (color.startsWith("#") ? setCorDaEmpresa(color) : setAccentColor(color))}>{color}</button>)}
  </>;
}
afterEach(() => { cleanup(); localStorage.clear(); document.documentElement.removeAttribute("style"); });

describe("contraste de cada cor personalizada", () => {
  it.each(["light", "dark"])("mantém texto, ações e foco legíveis no tema %s", (theme) => {
    render(<ThemeProvider><Controls /></ThemeProvider>);
    if (theme === "dark") fireEvent.click(screen.getByText("Escuro"));
    for (const color of CORES) {
      fireEvent.click(screen.getByText(color));
      // O que a tela vê: os tokens do CSS, com os que o tema escreveu na raiz por cima.
      const raiz = document.documentElement.style;
      const vivos = { ...(theme === "dark" ? escuro : claro), ...Object.fromEntries(Array.from(raiz, (n) => [n, raiz.getPropertyValue(n)])) };
      const token = (nome: string) => resolver(nome, vivos)!;
      expect(token("--primary"), "a cor escolhida chegou ao tema").toBe((color.startsWith("#") ? rampaDaCor(color) : CORES_DE_DESTAQUE.find((c) => c.value === color)!.rampa)[theme === "dark" ? 100 : 80]);
      for (const fundo of ["--primary-fill", "--primary-hover", "--primary-active"]) {
        expect(contrast(token(fundo), token("--primary-foreground")), `${theme}/${color} ${fundo}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(token("--accent-foreground"), token("--accent")), `${theme}/${color} selecionado`).toBeGreaterThanOrEqual(4.5);
      for (const surface of ["--background", "--card", "--muted"]) {
        // 4,496 é o azul do Fluent sobre o cinza do Fluent.
        expect(contrast(token("--primary"), token(surface)), `${theme}/${color} texto em ${surface}`).toBeGreaterThanOrEqual(4.45);
        expect(contrast(token("--ring"), token(surface)), `${theme}/${color} foco em ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
