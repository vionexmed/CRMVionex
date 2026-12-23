/**
 * O esqueleto de cada página é a própria página, medida da última vez que ela esteve pronta:
 * onde ficava cada cartão, coluna, linha e texto. Assim ele tem o mesmo desenho e a mesma
 * quantidade de itens, e uma tela que mudar não precisa de um esqueleto novo.
 *
 * O CONTEÚDO NÃO É GUARDADO. Texto vira uma barra do tamanho dele. A exceção é o que é fixo da
 * tela: títulos de seção, cabeçalhos de tabela e o que está em `data-fiel` (lateral, barra de
 * ferramentas, abas), sem os trechos com algarismos. Onde o título é um dado (o nome de um negócio, uma
 * conversa), `data-traco` manda barra em tudo dali para dentro. Tudo some do aparelho ao sair da conta.
 */
export const Tipo = { Superficie: 0, Bloco: 1, Texto: 2, Icone: 3, Imagem: 4 } as const;
export type Tracado = [viewBox: string, proporcao: string, ...caminhos: [d: string, espessura: number, transform: string][]];
export type No = [tipo: number, x: number, y: number, largura: number, altura: number, estilo: number, extra?: string | Tracado];
export type Foto = { estilos: string[]; nos: No[]; quando: number; versao?: string };

const PREFIXO = "vx:foto:";
/** Quantos itens cada consulta trouxe (`quantidades.ts`). */
export const QUANTIDADES = "vx:quantos";
const MAX_FOTOS = 60;
const MAX_NOS = 900;

type Modo = "fiel" | "traco" | null;
type Caixa = { x: number; y: number; dir: number; base: number };
const cruzar = (a: Caixa, b: Caixa): Caixa => ({ x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), dir: Math.min(a.dir, b.dir), base: Math.min(a.base, b.base) });
const caixaDe = (r: DOMRect): Caixa => ({ x: r.left, y: r.top, dir: r.right, base: r.bottom });
const cabe = (c: Caixa) => c.dir - c.x >= 1 && c.base - c.y >= 1;

const cor = (texto: string) => {
  const n = texto.match(/[\d.]+/g)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0, a = 1] = n;
  const tom = (Math.max(r, g, b) - Math.min(r, g, b)) * a;
  return { opaca: n.length >= 3 && a > 0.02, viva: tom > 24, tingida: tom > 6 };
};

/** O corte de quem rola em volta. Guardar a peça inteira evita borda e reticências onde ela só continua para fora. */
const recorte = (r: Caixa, corte: Caixa) => {
  const cortes = [corte.y - r.y, r.dir - corte.dir, r.base - corte.base, corte.x - r.x];
  return cortes.some((v) => v > 0) && `clip-path:inset(${cortes.map((v) => (v > 0 ? `${Math.round(v)}px` : "-24px")).join(" ")})`;
};

const LADOS = ["Top", "Right", "Bottom", "Left"] as const;

/** `palco` é a página ensaiada, invisível de propósito: ela entra na foto assim mesmo. */
export function fotografar(raiz: HTMLElement, palco?: Element): Foto {
  const nos: No[] = [];
  const estilos: string[] = [];
  const indices = new Map<string, number>();
  const estilo = (css: string) => {
    let i = indices.get(css);
    if (i === undefined) { i = estilos.push(css) - 1; indices.set(css, i); }
    return i;
  };
  const guardar = (tipo: number, c: Caixa, css: string, extra?: No[6]) => {
    if (!cabe(c) || nos.length >= MAX_NOS) return;
    const no: No = [tipo, Math.round(c.x * 2) / 2, Math.round(c.y * 2) / 2, Math.round((c.dir - c.x) * 2) / 2, Math.round((c.base - c.y) * 2) / 2, estilo(css)];
    if (extra !== undefined) no.push(extra);
    nos.push(no);
  };
  /** Um pedaço de texto sem o texto. Pedaços colados na mesma linha viram uma barra só. */
  const barra = (c: Caixa, corpo: number) => {
    const meio = (c.y + c.base) / 2;
    const b = { ...c, y: meio - corpo * 0.36, base: meio + corpo * 0.36 };
    const antes = nos[nos.length - 1];
    if (antes?.[0] === Tipo.Bloco && Math.abs(antes[2] - b.y) < 2 && b.x - (antes[1] + antes[3]) < 5 && b.x >= antes[1]) antes[3] = Math.round((b.dir - antes[1]) * 2) / 2;
    else guardar(Tipo.Bloco, b, "border-radius:4px");
  };
  const fonte = (cs: CSSStyleDeclaration) => `font:${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily};letter-spacing:${cs.letterSpacing};color:${cs.color}`;

  const superficie = (cs: CSSStyleDeclaration, r: Caixa, corte: Caixa, fiel: boolean) => {
    // Um degradê só aparece onde ele é da tela (o rosto do agente), nunca num gráfico.
    const degrade = fiel && cs.backgroundImage.includes("gradient") && cs.backgroundImage;
    const fundo = cor(cs.backgroundColor).opaca || !!degrade;
    // Vermelho de atraso, laranja de meta: é o dado que tinge, e ele ainda não chegou.
    const neutra = (c: string, token: string) => (!fiel && cor(c).tingida ? `hsl(var(${token}))` : c);
    const bordas = LADOS.map((l) => cs[`border${l}Style`] !== "none" && parseFloat(cs[`border${l}Width`]) > 0 && cor(cs[`border${l}Color`]).opaca);
    const sombra = cs.boxShadow !== "none";
    if (!fundo && !sombra && !bordas.some(Boolean)) return;
    if (!cabe(cruzar(r, corte))) return;
    const css = [
      degrade ? `background:${degrade}` : fundo && `background:${neutra(cs.backgroundColor, "--card")}`,
      sombra && `box-shadow:${cs.boxShadow}`,
      ...LADOS.map((l, i) => bordas[i] && `border-${l.toLowerCase()}:${cs[`border${l}Width`]} ${cs[`border${l}Style`]} ${neutra(cs[`border${l}Color`], "--border")}`),
      cs.borderRadius !== "0px" && `border-radius:${cs.borderRadius}`,
      recorte(r, corte),
    ].filter(Boolean).join(";");
    guardar(Tipo.Superficie, r, css);
  };

  const desenho = (svg: SVGSVGElement, r: Caixa, corte: Caixa, fiel: boolean) => {
    const pequeno = r.dir - r.x <= 40 && r.base - r.y <= 40;
    if (pequeno && !fiel) return guardar(Tipo.Bloco, cruzar(r, corte), "border-radius:5px");
    if (!cabe(cruzar(r, corte))) return;
    const caminhos: [string, number, string][] = [];
    for (const forma of svg.querySelectorAll<SVGGraphicsElement>("path, rect, circle")) {
      const cs = getComputedStyle(forma);
      // O pontilhado de um fundo não é uma mancha do tamanho da tela.
      if (forma.closest("defs, pattern") || cs.fill.startsWith("url(")) continue;
      if (forma instanceof SVGPathElement) {
        const d = forma.getAttribute("d") ?? "";
        const espessura = cs.stroke !== "none" ? parseFloat(cs.strokeWidth) || 0 : 0;
        if (d.length < 3000) caminhos.push([d, espessura, forma.getAttribute("transform") ?? ""]);
      } else if (forma instanceof SVGCircleElement) {
        // Cada fatia de uma rosca é um círculo tracejado: sem os dados, é o anel inteiro, uma vez.
        const [cx, cy, raio] = ["cx", "cy", "r"].map((a) => parseFloat(forma.getAttribute(a) ?? "0"));
        const d = `M${cx - raio} ${cy}a${raio} ${raio} 0 1 0 ${2 * raio} 0a${raio} ${raio} 0 1 0 ${-2 * raio} 0`;
        if (raio && !caminhos.some((c) => c[0] === d)) caminhos.push([d, cs.stroke !== "none" ? parseFloat(cs.strokeWidth) || 0 : 0, ""]);
      } else if (cs.fill !== "none") guardar(Tipo.Bloco, cruzar(caixaDe(forma.getBoundingClientRect()), corte), "border-radius:3px");
    }
    if (caminhos.length) guardar(Tipo.Icone, r, `color:${fiel ? getComputedStyle(svg).color : "hsl(var(--esqueleto))"}`, [svg.getAttribute("viewBox") ?? "0 0 20 20", svg.getAttribute("preserveAspectRatio") ?? "", ...caminhos]);
  };

  /** A luz em volta da caixa do agente. */
  const brilho = (el: HTMLElement, r: Caixa, corte: Caixa) => {
    for (const p of ["::before", "::after"]) {
      const cs = getComputedStyle(el, p);
      if (cs.content === "none" || cs.position !== "absolute" || !cs.backgroundImage.includes("gradient")) continue;
      const [topo, direita, base, esquerda] = [cs.top, cs.right, cs.bottom, cs.left].map(parseFloat);
      const c = { x: r.x + esquerda, y: r.y + topo, dir: r.dir - direita, base: r.base - base };
      guardar(Tipo.Superficie, c, [`background:${cs.backgroundImage}`, `border-radius:${cs.borderRadius}`, `opacity:${cs.opacity}`, cs.filter !== "none" && `filter:${cs.filter}`, recorte(c, corte)].filter(Boolean).join(";"));
    }
  };

  /** A marca da aba aberta é um pseudo-elemento: não está na árvore, mas está na tela. */
  const marca = (el: HTMLElement, r: Caixa, corte: Caixa) => {
    for (const p of ["::before", "::after"]) {
      const cs = getComputedStyle(el, p);
      if (cs.content === "none" || cs.position !== "absolute" || !cor(cs.backgroundColor).opaca) continue;
      const x = r.x + parseFloat(cs.left), y = r.y + parseFloat(cs.top);
      guardar(Tipo.Superficie, cruzar({ x, y, dir: x + parseFloat(cs.width), base: y + parseFloat(cs.height) }, corte), `background:${cs.backgroundColor};border-radius:${cs.borderRadius}`);
    }
  };

  const visitar = (el: Element, corte: Caixa, herdado: Modo) => {
    if (nos.length >= MAX_NOS) return;
    const r = caixaDe(el.getBoundingClientRect());
    const temArea = cabe(r);
    if (temArea && !cabe(cruzar(r, corte))) return;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || (parseFloat(cs.opacity) < 0.05 && el !== palco) || el.hasAttribute("data-fora-da-foto")) return;
    if (el instanceof SVGSVGElement) return desenho(el, r, corte, herdado === "fiel");
    if (!(el instanceof HTMLElement)) return;
    // `.sr-only`: existe para o leitor de tela, não na tela.
    if (cs.position === "absolute" && r.dir - r.x <= 1 && r.base - r.y <= 1) return;
    // O que está escrito mais perto manda; as etiquetas de sempre só valem fora de um trecho de dados.
    const modo: Modo = el.hasAttribute("data-traco") ? "traco" : el.hasAttribute("data-fiel") ? "fiel"
      : herdado ?? (el.matches("h1, h2, th, dt, label, [role=columnheader], [role=tab]") ? "fiel" : null);
    const fiel = modo === "fiel";

    if (el.matches("img, canvas, video")) {
      if (fiel && el instanceof HTMLImageElement) guardar(Tipo.Imagem, r, `object-fit:${cs.objectFit}`, el.src);
      else guardar(Tipo.Bloco, cruzar(r, corte), `border-radius:${cs.borderRadius}`);
      return;
    }
    if (temArea && !fiel) {
      const fundo = cor(cs.backgroundColor);
      const baixo = r.base - r.y <= 46;
      const botao = el.matches("button, a") && (fundo.opaca || cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0);
      // O trilho de uma barra de progresso: quem vira bloco é o preenchimento.
      const trilho = !!el.firstElementChild && !el.textContent && cor(getComputedStyle(el.firstElementChild).backgroundColor).viva;
      // Selo ou seletor com contorno é o contorno e uma barra dentro, e não uma mancha cinza.
      const contornado = !fundo.viva && cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0 && cor(cs.borderTopColor).opaca && !!el.textContent;
      const pequeno = baixo && !contornado && (botao || (fundo.opaca && r.dir - r.x <= 240));
      if ((fundo.viva && (baixo || !el.textContent)) || (pequeno && !trilho)) return guardar(Tipo.Bloco, cruzar(r, corte), `border-radius:${cs.borderRadius}`);
    }
    // O número do sininho muda o tempo todo: sem ele, melhor que com um risco no lugar.
    if (fiel && cor(cs.backgroundColor).viva && /^\s*\d+\+?\s*$/.test(el.textContent ?? "")) return;
    // A barra de baixo do celular cobre a página: o que ficou atrás dela não se vê.
    if (temArea && cs.position === "fixed" && cor(cs.backgroundColor).opaca) {
      const visiveis = nos.filter(([tipo, x, y, w, h]) => tipo === Tipo.Superficie || !(x + w / 2 > r.x && x + w / 2 < r.dir && y + h > r.y && y < r.base));
      nos.splice(0, nos.length, ...visiveis);
    }
    if (temArea) superficie(cs, r, corte, fiel);
    if (fiel && temArea) brilho(el, r, corte);
    if (fiel && el.matches("[aria-selected=true], [aria-current], [data-state=active]")) marca(el, r, corte);

    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      const dentro = { ...r, x: r.x + parseFloat(cs.paddingLeft), dir: r.dir - parseFloat(cs.paddingRight) };
      if (fiel && !el.value && el.placeholder) guardar(Tipo.Texto, dentro, `${fonte(cs)};color:hsl(var(--muted-foreground))`, el.placeholder);
      else if (el.value || el.placeholder) barra({ ...dentro, dir: Math.min(dentro.dir, dentro.x + (el.value || el.placeholder).length * 7) }, parseFloat(cs.fontSize));
      return;
    }
    const recorta = cs.overflowX !== "visible" || cs.overflowY !== "visible";
    const dentro = recorta && temArea ? cruzar(corte, r) : corte;
    for (const filho of el.childNodes) {
      if (filho instanceof Element) { visitar(filho, dentro, modo); continue; }
      let texto = filho.nodeType === Node.TEXT_NODE ? (filho.textContent ?? "").replace(/\s+/g, " ") : "";
      if (!texto.trim()) continue;
      // O espaço na ponta só ocupa lugar entre dois textos: `Ctrl K` são dois pedaços.
      if (!filho.previousSibling) texto = texto.trimStart();
      if (!filho.nextSibling) texto = texto.trimEnd();
      const trecho = document.createRange();
      trecho.selectNodeContents(filho);
      // Texto com reticências devolve a mesma linha em dois pedaços.
      const inteiras: Caixa[] = [];
      for (const l of [...trecho.getClientRects()].map(caixaDe)) {
        const antes = inteiras[inteiras.length - 1];
        if (antes && Math.abs(antes.y - l.y) < 2) antes.dir = Math.max(antes.dir, l.dir);
        else inteiras.push(l);
      }
      const linhas = inteiras.map((l) => cruzar(l, dentro)).filter(cabe);
      if (fiel && linhas.length === 1 && inteiras.length === 1 && (!/\d/.test(texto) || el.dataset.fiel === "com-numeros"))
        guardar(Tipo.Texto, cs.textOverflow === "ellipsis" ? cruzar(inteiras[0], { ...r, dir: r.dir - parseFloat(cs.paddingRight) }) : inteiras[0], [fonte(cs), recorte(inteiras[0], corte)].filter(Boolean).join(";"), cs.textTransform === "uppercase" ? texto.toUpperCase() : texto);
      else for (const l of linhas) barra(l, parseFloat(cs.fontSize));
    }
  };

  // Um pouco além da janela: a borda de um cartão que continua para baixo não pode aparecer na beirada.
  visitar(raiz, { x: -60, y: -60, dir: window.innerWidth + 60, base: window.innerHeight + 60 }, null);
  return { estilos, nos, quando: Date.now() };
}

/** O que muda o desenho da tela: a rota, a visão, a largura, a lateral e o tema. */
export function chaveDaFoto(pathname: string, busca: string) {
  const params = new URLSearchParams(busca);
  const visao = ["aba", "visao", "ver"].map((p) => params.get(p) ?? "").join(",");
  const lendo = params.has("thread") || params.has("mensagem") ? "+" : "";
  const rota = pathname.replace(/\/+$/, "").replace(/\/[0-9a-f-]{20,}$/i, "/:id");
  return `${rota}?${visao}${lendo}`;
}
function chaveCompleta(chave: string) {
  let lateral = "";
  try { lateral = localStorage.getItem("vx-sidebar-open") ?? ""; } catch { /* sem preferência */ }
  return `${PREFIXO}${chave}|${window.innerWidth}|${lateral}|${document.documentElement.classList.contains("dark") ? "d" : "l"}`;
}

/** O arquivo de entrada leva o resumo do build no nome: mudou, a tela pode ter mudado. */
const versaoDeAgora = () => document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? "";
/** Foto de uma versão anterior só serve até o arquivo da página chegar. */
export const estaEmDia = (foto: Foto | null) => foto?.versao === versaoDeAgora();

export function lerFoto(chave: string): Foto | null {
  try {
    const f = JSON.parse(localStorage.getItem(chaveCompleta(chave)) ?? "null") as Foto | null;
    return f && Array.isArray(f.nos) && Array.isArray(f.estilos) && f.nos.length > 0 ? f : null;
  } catch { return null; }
}

const fotosGuardadas = () => Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO));

export function guardarFoto(chave: string, foto: Foto) {
  try {
    const completa = chaveCompleta(chave);
    const outras = fotosGuardadas().filter((k) => k !== completa);
    if (outras.length >= MAX_FOTOS) {
      const idade = (k: string) => { try { return (JSON.parse(localStorage.getItem(k) ?? "{}") as Partial<Foto>).quando ?? 0; } catch { return 0; } };
      outras.map((k) => [k, idade(k)] as const).sort((a, b) => a[1] - b[1]).slice(0, 10).forEach(([k]) => localStorage.removeItem(k));
    }
    localStorage.setItem(completa, JSON.stringify({ ...foto, versao: versaoDeAgora() }));
  } catch { /* Sem espaço ou sem armazenamento: a próxima espera usa o desenho padrão da rota. */ }
}

export function limparFotos() {
  try { [...fotosGuardadas(), QUANTIDADES].forEach((k) => localStorage.removeItem(k)); } catch { /* nada guardado */ }
}
