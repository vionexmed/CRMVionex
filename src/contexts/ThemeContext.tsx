import { createContext, useContext, useEffect, useLayoutEffect, useState, ReactNode } from "react";
import { COR_PADRAO, corDeDestaque, tokensDaCor } from "@/lib/cores-de-destaque";
import { BRILHO_PADRAO, brilhosPara, lerBrilho, tokensDoBrilho } from "@/lib/brilho-da-ia";

type Theme = "light" | "dark" | "system";
type Fonte = "fluent" | "system" | "inter";
type Density = "compact" | "normal" | "comfortable";

interface ThemeContextType {
  theme: Theme;
  setTheme: (t: Theme) => void;
  density: Density;
  setDensity: (d: Density) => void;
  accentColor: string;
  setAccentColor: (c: string) => void;
  /** `#rrggbb` da empresa. Quando há, vale para a equipe toda, no lugar da escolha de cada um. */
  corDaEmpresa: string | null;
  setCorDaEmpresa: (c: string | null) => void;
  /** As cores em volta da caixa da IA. */
  brilho: string;
  setBrilho: (b: string) => void;
  font: Fonte;
  setFont: (f: Fonte) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "system",
  setTheme: () => {},
  density: "normal",
  setDensity: () => {},
  accentColor: COR_PADRAO,
  setAccentColor: () => {},
  corDaEmpresa: null,
  setCorDaEmpresa: () => {},
  brilho: BRILHO_PADRAO,
  setBrilho: () => {},
  font: "fluent",
  setFont: () => {},
});

export const useTheme = () => useContext(ThemeContext);

/** Pilhas de fonte. A do Fluent é a mesma do index.css (o padrão). */
export const FONTES: Record<Fonte, { nome: string; pilha: string; titulo?: string }> = {
  fluent: {
    nome: "Padrão",
    pilha: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Text', 'Segoe UI Variable', 'Segoe UI', Selawik, Roboto, 'Helvetica Neue', sans-serif",
    titulo: "-apple-system, BlinkMacSystemFont, 'Segoe UI Variable Display', 'Segoe UI Variable', 'Segoe UI', Selawik, Roboto, 'Helvetica Neue', sans-serif",
  },
  system: {
    nome: "Fonte do sistema",
    pilha: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Segoe UI', Inter, system-ui, sans-serif",
  },
  inter: {
    nome: "Inter",
    pilha: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
  },
};

/** A Inter só é baixada para quem a escolhe em Aparência; a fonte padrão é servida pelo próprio app. */
function carregarInter() {
  if (document.getElementById("vionex-font-inter")) return;
  const link = document.createElement("link");
  link.id = "vionex-font-inter";
  link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap";
  document.head.appendChild(link);
}

/**
 * As preferências mudaram de prefixo. Quem já escolheu tema, densidade, cor ou
 * fonte continua com a escolha: o valor antigo é levado para a chave nova uma vez
 * e a antiga é apagada. O `index.html` faz o mesmo com o tema, antes do React.
 */
function migrarPreferencias() {
  try {
    for (const nome of ["theme", "density", "accent", "font", "visual"]) {
      const antiga = `fc-${nome}`;
      const valor = localStorage.getItem(antiga);
      if (valor === null) continue;
      if (localStorage.getItem(`vionex-${nome}`) === null) localStorage.setItem(`vionex-${nome}`, valor);
      localStorage.removeItem(antiga);
    }
  } catch { /* sem armazenamento */ }
}
migrarPreferencias();

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => (localStorage.getItem("vionex-theme") as Theme) || "light");
  const [density, setDensityState] = useState<Density>(() => (localStorage.getItem("vionex-density") as Density) || "normal");
  /*
   * Antes, o valor gravado era o padrão da época, não uma escolha.
   * Quem vem de lá (sem `vionex-visual`) começa na cor de sistema; daí em diante o
   * que estiver salvo é escolha e vale.
   */
  const [accentColor, setAccentState] = useState(() => {
    try {
      if (!localStorage.getItem("vionex-visual")) {
        localStorage.setItem("vionex-visual", "fluent2");
        localStorage.setItem("vionex-accent", COR_PADRAO);
        return COR_PADRAO;
      }
      return corDeDestaque(localStorage.getItem("vionex-accent")).value;
    } catch {
      return COR_PADRAO;
    }
  });

  const [corDaEmpresa, setCorDaEmpresa] = useState<string | null>(null);

  const [brilho, setBrilhoState] = useState(() => {
    try { return lerBrilho(localStorage.getItem("vionex-brilho")); } catch { return BRILHO_PADRAO; }
  });

  const [font, setFontState] = useState<Fonte>(() => {
    // `vionex-font` só é gravado quando alguém escolhe, então o que está lá é escolha.
    try {
      const salva = localStorage.getItem("vionex-font");
      return salva === "system" || salva === "inter" ? salva : "fluent";
    } catch { return "fluent"; }
  });

  const applyTheme = (t: Theme) => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    if (t === "system") {
      const sys = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
      root.classList.add(sys);
    } else {
      root.classList.add(t);
    }
  };

  /**
   * A DENSIDADE ERA UM CONTROLE MORTO.
   *
   * `density` era guardada no localStorage e desenhada em Configurações →
   * Aparência com três opções — e NADA no CSS lia o valor. Não existia
   * `data-density` em lugar nenhum: escolher "compacto" ou "confortável" não
   * mudava um pixel, e o único jeito de descobrir era medir.
   *
   * Agora ela é o eixo do respiro: o CSS lê `data-density` na raiz e ajusta os
   * tokens de espaçamento. É o que permite arejar o produto sem tirar de quem
   * prefere a densidade antiga.
   */
  const applyDensity = (d: Density) => {
    document.documentElement.dataset.density = d;
  };

  /**
   * Só os degraus da rampa. Quem decide qual degrau vira botão, link ou seleção em
   * cada tema é o `index.css`, então trocar de claro para escuro não passa por aqui.
   * A cor padrão já é a do CSS: nela, o estilo em linha sai.
   */
  const applyAccent = (color: string) => {
    const raiz = document.documentElement.style;
    for (const [token, valor] of Object.entries(tokensDaCor(color))) {
      if (color === COR_PADRAO) raiz.removeProperty(token);
      else raiz.setProperty(token, valor);
    }
  };

  useEffect(() => { applyTheme(theme); }, [theme]);
  useLayoutEffect(() => { applyAccent(corDaEmpresa ?? accentColor); }, [corDaEmpresa, accentColor]);
  useLayoutEffect(() => {
    const { cores } = brilhosPara(corDaEmpresa ?? accentColor).find((b) => b.value === brilho)!;
    for (const [token, valor] of Object.entries(tokensDoBrilho(cores))) document.documentElement.style.setProperty(token, valor);
  }, [brilho, corDaEmpresa, accentColor]);

  useEffect(() => { applyDensity(density); }, [density]);

  useEffect(() => {
    const root = document.documentElement;
    if (font === "inter") carregarInter();
    root.dataset.font = font;
    root.classList.toggle("font-inter", font === "inter");
    root.style.setProperty("--font-ui", FONTES[font].pilha);
    root.style.setProperty("--font-display", FONTES[font].titulo ?? FONTES[font].pilha);
  }, [font]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => { if (theme === "system") applyTheme("system"); };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, [theme]);

  // No papel o tema é sempre o claro: no escuro o PDF sairia com o fundo do sistema.
  useEffect(() => {
    const root = document.documentElement;
    let escuro = false;
    const antes = () => { escuro = root.classList.contains("dark"); if (escuro) root.classList.replace("dark", "light"); };
    const depois = () => { if (escuro) root.classList.replace("light", "dark"); escuro = false; };
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", depois);
    return () => { window.removeEventListener("beforeprint", antes); window.removeEventListener("afterprint", depois); };
  }, []);

  const setTheme = (t: Theme) => { setThemeState(t); localStorage.setItem("vionex-theme", t); };
  const setDensity = (d: Density) => { setDensityState(d); localStorage.setItem("vionex-density", d); };
  const setAccentColor = (c: string) => { setAccentState(c); localStorage.setItem("vionex-accent", c); };

  const setBrilho = (b: string) => { setBrilhoState(b); try { localStorage.setItem("vionex-brilho", b); } catch { /* sem armazenamento */ } };
  const setFont = (f: Fonte) => { setFontState(f); try { localStorage.setItem("vionex-font", f); } catch { /* sem armazenamento */ } };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, density, setDensity, accentColor, setAccentColor, corDaEmpresa, setCorDaEmpresa, brilho, setBrilho, font, setFont }}>
      {children}
    </ThemeContext.Provider>
  );
}
