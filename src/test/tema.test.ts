/**
 * Sete defeitos de tema que ninguém tinha visto.
 *
 * Todos invisíveis em revisão de código e visíveis na tela — mas só se você
 * trocar de tema ou de cor de destaque, o que raramente se faz ao revisar. Por
 * isso viram teste.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { CORES_DE_DESTAQUE, COR_PADRAO } from "@/lib/cores-de-destaque";

const ler = (p: string) => readFileSync(p, "utf8");
const CSS = ler("src/index.css");
/**
 * Sem comentários.
 *
 * Duas regras deste arquivo liam o CSS cru e acabaram medindo a PROSA dentro
 * dos blocos em vez das declarações -- uma delas passou meses verde guardando
 * uma regra que já não existia. É a armadilha que o CLAUDE.md registra como
 * regra de como escrever teste aqui: varredura tem de apagar o comentário
 * antes de procurar.
 */
const CSS_LIMPO = CSS.replace(/\/\*[\s\S]*?\*\//g, "");
const HTML = ler("index.html");

describe("um sistema de aviso só", () => {
  /**
   * `sonner` era montado no App e tinha ZERO chamadas no projeto inteiro — os 56
   * arquivos que dão aviso usam o toast do Radix. Ainda por cima com
   * `theme = "dark"` cravado, então todo aviso dele sairia escuro no tema claro.
   */
  it("o sonner foi removido", () => {
    expect(existsSync("src/components/ui/sonner.tsx")).toBe(false);
    const app = ler("src/App.tsx");
    expect(app).not.toContain("<Sonner />");
    expect(app).not.toContain("ui/sonner");
  });

  it("não voltou como dependência", () => {
    const pkg = JSON.parse(ler("package.json"));
    expect(pkg.dependencies).not.toHaveProperty("sonner");
  });
});

describe("o tema é aplicado antes do primeiro pixel", () => {
  /**
   * O `<html>` vinha com `class="dark"` cravada e o `main.tsx` apenas ADICIONAVA
   * a classe salva, sem remover — com tema claro o documento ficava "dark light"
   * ao mesmo tempo, e a página renderizava escura até o React montar.
   */
  it("o html não crava mais um tema", () => {
    expect(HTML).not.toMatch(/<html[^>]*class="[^"]*dark/);
  });

  it("existe script síncrono no head", () => {
    // Arquivo externo chegaria tarde demais para evitar a piscada.
    const head = HTML.slice(0, HTML.indexOf("</head>"));
    expect(head).toContain('localStorage.getItem("vionex-theme")');
    expect(head).toContain("prefers-color-scheme: dark");
  });

  it("o script tolera armazenamento bloqueado", () => {
    // Navegador com cookies/armazenamento desligado lançaria, e a página ficaria
    // sem classe nenhuma.
    const head = HTML.slice(0, HTML.indexOf("</head>"));
    expect(head).toMatch(/catch\s*\(/);
  });

  it("main.tsx não aplica tema de novo", () => {
    const main = ler("src/main.tsx");
    expect(main).not.toMatch(/classList\.add\(savedTheme\)/);
  });
});

describe("a cor de destaque chega em todo lugar", () => {
  /**
   * O botão primário tinha o teal cravado em cinco valores — dois gradientes e
   * três sombras. Trocar a cor em Configurações mudava tudo menos o botão mais
   * importante da tela.
   */
  it("o botão primário deriva da cor de destaque", () => {
    const bloco = CSS.slice(CSS.indexOf(".vx-btn-primary"), CSS.indexOf(".vx-card"));
    expect(bloco).toContain("hsl(var(--primary-fill))");
    expect(bloco).not.toMatch(/hsl\(187 \d+% \d+%\)/);
    expect(bloco).not.toMatch(/rgba\(0, ?123, ?138/);
  });

  /** A folha de estilo desenha o primeiro quadro; o ThemeContext, os seguintes. Diferentes, a tela pisca de cor. */
  it("a rampa do CSS é a da cor padrão", () => {
    const { rampa } = CORES_DE_DESTAQUE.find((c) => c.value === COR_PADRAO)!;
    for (const [degrau, valor] of Object.entries(rampa)) expect(CSS, `--marca-${degrau}`).toContain(`--marca-${degrau}: ${valor};`);
  });

  it("o seletor oferece todas as cores, e a padrão é uma delas", () => {
    expect(ler("src/components/settings/AppearanceTab.tsx")).toContain("CORES_DE_DESTAQUE.map(");
    expect(CORES_DE_DESTAQUE.map((c) => c.value)).toContain(COR_PADRAO);
  });
});

describe("os tokens --vx-* funcionam no tema escuro", () => {
  const raiz = CSS.slice(0, CSS.indexOf(".dark {"));
  const escuro = CSS.slice(CSS.indexOf(".dark {"));
  const nomes = (t: string) => new Set([...t.matchAll(/^\s*(--vx-[\w-]+):/gm)].map((m) => m[1]));

  /**
   * A página de Marketing consome estes tokens 115 vezes e é a única que os usa.
   * Sem variante escura, ela ignorava o tema inteiro — `--vx-navy` é quase preto,
   * então o título ficava invisível sobre fundo escuro.
   */
  it("todo token tem par no tema escuro", () => {
    const semPar = [...nomes(raiz)].filter((n) => !nomes(escuro).has(n));
    expect(semPar).toEqual([]);
  });

  /**
   * Eram 21 tokens `--vx-*`. Sobraram CINCO, e não por descuido: os outros
   * dezesseis duplicavam tokens que o sistema já tinha.
   *
   *   --vx-navy, --vx-grafite    →  --foreground
   *   --vx-text-2, --vx-text-3   →  --muted-foreground  (o text-3 era o MESMO
   *                                 valor: #9AA3B0)
   *   --vx-green                 →  --success       (#0A6640, idêntico)
   *   --vx-red                   →  --destructive   (#B02020, idêntico)
   *   --vx-amber                 →  --warning       (#92610A, idêntico)
   *   --vx-teal*                 →  --primary, que é TROCÁVEL -- o teal fixo
   *                                 ignorava a cor escolhida pelo usuário
   *
   * Os cinco que ficam são identidade de terceiros e não seguem tema nenhum:
   * o azul do Meta, o vermelho do Google e uma cor de série de gráfico.
   */
  it("os que restam são identidade de marca, não tema", () => {
    expect([...nomes(raiz)].sort()).toEqual([
      "--vx-google", "--vx-google-bg", "--vx-meta", "--vx-meta-bg", "--vx-purple",
    ]);
  });
});

describe("título usa o token de texto", () => {
  /**
   * Era `hsl(217 72% 14%)` cravado, com uma regra `.dark` compensando. O título
   * ignorava `--foreground`: mudar o token não mudava o título.
   */
  it("h1..h4 não têm cor própria", () => {
    const bloco = CSS.slice(CSS.indexOf("h1, h2, h3, h4 {"));
    const regra = bloco.slice(0, bloco.indexOf("}"));
    expect(regra).toContain("hsl(var(--foreground))");
    expect(regra).not.toMatch(/hsl\(217 72% 14%\)/);
  });

  it("a regra .dark que compensava saiu", () => {
    expect(CSS).not.toContain(".dark h1, .dark h2");
  });
});

/**
 * A lateral navy — a âncora da tela.
 *
 * Cheguei a clareá-la inteira, na direção "editorial", e a escolha foi voltar:
 * no formato de painel de comando a lateral escura ancora a tela pela esquerda
 * e a luz fica onde o trabalho está. É também a identidade do Vionex.
 *
 * O que NÃO voltou foi o descuido: as opacidades, a pastilha ativa e a barra de
 * rolagem continuam derivando de token, e a cor de destaque segue trocável.
 */
describe("a lateral ancora a tela", () => {
  const bloco = (seletor: string) => {
    const i = CSS.indexOf(seletor);
    return CSS.slice(i, CSS.indexOf("}", i));
  };
  const valor = (escopo: string, token: string) =>
    bloco(escopo).match(new RegExp(`${token}:\\s*([^;]+);`))?.[1]?.trim();

  /**
   * A moldura (barra de cima e lateral) é um tom de cinza, e a folha de conteúdo, mais clara,
   * se lê como o plano da frente. O teste trava a relação, não o valor.
   */
  it("no claro a moldura é mais escura que a folha, sem virar cinza pesado", () => {
    const lum = (v?: string) => Number(v?.match(/([\d.]+)%\s*$/)?.[1] ?? 0);
    const moldura = lum(valor(":root {", "--sidebar-background"));
    expect(moldura).toBeLessThan(lum(valor(":root {", "--background")));
    expect(moldura).toBeGreaterThan(90);
  });

  /** O texto da lateral clara tem contraste: item e rótulo escuros, nunca branco. */
  it("no claro o texto da lateral é escuro", () => {
    const lum = (v?: string) => Number(v?.match(/(\d+)%\s*$/)?.[1] ?? 100);
    expect(lum(valor(":root {", "--sidebar-foreground"))).toBeLessThan(40);
    expect(lum(valor(":root {", "--sidebar-muted"))).toBeLessThan(50);
    expect(lum(valor(":root {", "--sidebar-accent-foreground"))).toBeLessThan(40);
  });

  /**
   * O texto tem de ter a MESMA temperatura do fundo. Já foi cinza puro sobre
   * fundo azulado, que parece sujo; no Fluent os dois são neutros puros, então
   * agora o tingido é que destoaria.
   */
  it("o texto da lateral tem a temperatura do fundo dela", () => {
    const saturacao = (v?: string) => Number(v?.split(" ")[1]?.replace("%", ""));
    expect(saturacao(valor(":root {", "--sidebar-foreground"))).toBe(saturacao(valor(":root {", "--sidebar-background")));
  });

  /** Um `var()`, e não o mesmo valor copiado: trocar a cor de destaque muda as duas juntas. */
  it("a cor de destaque da lateral é a do conteúdo", () => {
    expect(valor(":root {", "--sidebar-primary")).toBe("var(--primary)");
  });

  /**
   * Fundo neutro ("você está aqui" é orientação) e a cor de destaque só na marca à esquerda
   * e no ícone. Tudo de token: valor cravado deixaria o item na cor antiga.
   */
  it("no item ativo, a cor de destaque fica na marca e no ícone", () => {
    const regra = (seletor: string) => {
      const i = CSS_LIMPO.indexOf(seletor);
      expect(i, `regra ${seletor} não encontrada`).toBeGreaterThan(-1);
      return CSS_LIMPO.slice(i, CSS_LIMPO.indexOf("}", i));
    };
    expect(regra(".vx-nav-active, .vx-nav-active:hover {")).toContain("background: hsl(var(--sidebar-ativo))");
    expect(regra(".vx-nav-active::before {")).toContain("background: hsl(var(--sidebar-primary))");
    expect(regra(".vx-nav-active svg {")).toContain("color: hsl(var(--sidebar-primary))");
  });

  /**
   * No escuro a lateral continua a parte mais funda: mesma relação do claro,
   * para a tela não mudar de estrutura ao trocar de tema.
   */
  it("no escuro a lateral é mais escura que o conteúdo", () => {
    const lum = (v?: string) => Number(v?.match(/(\d+)%\s*$/)?.[1] ?? 0);
    expect(lum(valor(".dark {", "--sidebar-background")))
      .toBeLessThan(lum(valor(".dark {", "--background")));
  });

  /**
   * `--muted` era IDÊNTICO a `--background` (ambos `220 14% 97%`), e o truque
   * padrão de kanban — coluna cinza, cartão branco — era invisível. Ao voltar o
   * fundo para 97%, o muted teve de descer junto.
   */
  it("muted continua distinto do fundo", () => {
    expect(valor(":root {", "--muted")).not.toBe(valor(":root {", "--background"));
  });

  /**
   * Era um teal a 45% CRAVADO, que gritava e ignorava a troca de cor de
   * destaque. Deriva do texto da lateral, que já é claro sobre o navy.
   */
  it("a barra de rolagem deriva de token", () => {
    const i = CSS.indexOf('[data-sidebar="sidebar"], [data-sidebar="sidebar"] *');
    const trecho = CSS.slice(i, i + 260);
    expect(trecho).not.toMatch(/rgba?\(/);
    expect(trecho).toContain("--sidebar-foreground");
  });
});

