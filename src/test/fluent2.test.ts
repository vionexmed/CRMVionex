import { describe, it, expect } from "vitest";
import { globSync, readFileSync } from "node:fs";
import { webDarkTheme, webLightTheme } from "@fluentui/tokens";
import { hslParaHex, lerTokens } from "./tokens";

/**
 * O CRM segue o Fluent 2. O que dá para conferir sem abrir a tela está aqui:
 * os neutros são os da Microsoft, as medidas são as do sistema e nenhuma tela
 * volta a importar o conjunto de ícones antigo.
 */
const CSS = readFileSync("src/index.css", "utf8");
const { claro, escuro } = lerTokens(CSS);
const TW = readFileSync("tailwind.config.ts", "utf8");
const semComentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Cinza da Microsoft → canal único, para aceitar o arredondamento do HSL inteiro (±2 em 255). */
const canal = (hex: string) => parseInt(hex.replace("#", "").slice(0, 2), 16);

const NEUTROS_CLAROS = {
  "--background": "colorNeutralBackground2",
  "--card": "colorNeutralBackground1",
  "--popover": "colorNeutralBackground1",
  "--surface-2": "colorNeutralBackground3",
  "--secondary": "colorNeutralBackground4",
  "--muted": "colorNeutralBackground5",
  "--pressionado": "colorNeutralBackground1Pressed",
  "--foreground": "colorNeutralForeground1",
  "--neutral": "colorNeutralForeground2",
  "--muted-foreground": "colorNeutralForeground3",
  "--border": "colorNeutralStroke2",
  "--input": "colorNeutralStroke1",
  "--traco-forte": "colorNeutralStrokeAccessible",
} as const;

const NEUTROS_ESCUROS = {
  "--background": "colorNeutralBackground2",
  "--card": "colorNeutralBackground1",
  "--popover": "colorNeutralBackground1",
  "--muted": "colorNeutralBackground3",
  "--pressionado": "colorNeutralBackground1Pressed",
  "--foreground": "colorNeutralForeground1",
  "--neutral": "colorNeutralForeground2",
  "--muted-foreground": "colorNeutralForeground3",
  "--border": "colorNeutralStroke3",
  "--input": "colorNeutralStroke1",
  "--traco-forte": "colorNeutralStrokeAccessible",
} as const;

describe("os neutros são os tokens do Fluent 2", () => {
  it.each(Object.entries(NEUTROS_CLAROS))("claro: %s = %s", (token, nome) => {
    const nosso = hslParaHex(claro[token])!;
    expect(Math.abs(canal(nosso) - canal(webLightTheme[nome]))).toBeLessThanOrEqual(2);
  });
  it.each(Object.entries(NEUTROS_ESCUROS))("escuro: %s = %s", (token, nome) => {
    const nosso = hslParaHex(escuro[token])!;
    expect(Math.abs(canal(nosso) - canal(webDarkTheme[nome]))).toBeLessThanOrEqual(2);
  });
});

describe("medidas e movimento do Fluent 2", () => {
  it("cantos: superfície 12px, menu 8px, controle 6px, todos da rampa do Fluent", () => {
    expect(claro["--radius"]).toBe("0.75rem");
    expect(claro["--radius-menu"]).toBe("0.5rem");
    expect(claro["--radius-control"]).toBe("0.375rem");
    expect(webLightTheme.borderRadius2XLarge).toBe("12px");
    expect(webLightTheme.borderRadiusXLarge).toBe("8px");
    expect(webLightTheme.borderRadiusLarge).toBe("6px");
  });
  it("controle médio de 32px", () => expect(claro["--control-h"]).toBe("32px"));
  it("corpo 14/20, sem letter-spacing", () => {
    const corpo = CSS.slice(CSS.indexOf("  body {"), CSS.indexOf("h1, h2, h3, h4 {"));
    expect(corpo).toMatch(/font-size: 14px;\s*line-height: 20px;/);
    expect(semComentarios(corpo)).not.toContain("letter-spacing");
  });
  it("a curva de entrada é curveDecelerateMax/Mid", () => {
    expect(claro["--motion-ease"].replace(/\s/g, "")).toBe(webLightTheme.curveDecelerateMid.replace(/\s/g, "").replace("cubic-bezier(0,0,0,1)", "cubic-bezier(0,0,0,1)"));
  });
  it("o foco é o traço neutro, preto no claro e branco no escuro", () => {
    expect(hslParaHex(claro["--foco"])).toBe("#000000");
    expect(hslParaHex(escuro["--foco"])).toBe("#FFFFFF");
    expect(TW).toMatch(/ring: "hsl\(var\(--foco\)\)"/);
  });
});

describe("um conjunto de ícones só", () => {
  // Os logotipos de terceiros (Instagram, Facebook…) o Fluent não tem.
  const PERMITIDOS = ["src/components/icones.ts"];
  it("nenhum arquivo importa lucide-react direto", () => {
    const quem = globSync("src/**/*.{ts,tsx}")
      .filter((f) => !f.includes("/test/"))
      .filter((f) => /from "lucide-react"/.test(semComentarios(readFileSync(f, "utf8"))));
    expect(quem.filter((f) => !PERMITIDOS.includes(f))).toEqual([]);
  });
});

describe("defeitos de layout que não dão erro", () => {
  it("o ScrollArea não deixa o conteúdo crescer além do contêiner", () => {
    expect(semComentarios(readFileSync("src/components/ui/scroll-area.tsx", "utf8"))).toContain("[&>div]:!block");
  });
  it("faixa de abas com overflow não pode encolher num flex-col", () => {
    for (const f of ["src/components/layout/ListaV1.tsx", "src/components/ui/tabs.tsx"]) {
      expect(semComentarios(readFileSync(f, "utf8")), f).toMatch(/shrink-0/);
    }
  });
});
