/**
 * As cores de destaque, como RAMPAS: a mesma estrutura do Fluent 2, em que o tema
 * é uma rampa de marca e os papéis (botão, link, seleção, foco) apontam para os
 * degraus dela.
 *
 * "blue" é a `brandWeb`, a rampa padrão da Microsoft, e "violet" é a `brandTeams`;
 * as duas são cópia fiel de `@fluentui/tokens`. As outras partem de uma cor da
 * paleta do Fluent e têm, em cada degrau, a MESMA luminância do degrau azul: o
 * contraste conferido para o azul vale para todas.
 *
 * O CSS (`index.css`) aponta `--primary`, `--accent`, `--ring` e companhia para
 * `--marca-N`. Trocar a cor é trocar só a rampa; claro e escuro já saem certos.
 */
export const DEGRAUS_DA_MARCA = [20, 40, 60, 70, 80, 90, 100, 110, 120, 140, 160] as const;
export type Rampa = Record<(typeof DEGRAUS_DA_MARCA)[number], string>;

export const COR_PADRAO = "blue";

export const CORES_DE_DESTAQUE: readonly { value: string; nome: string; desc: string; rampa: Rampa }[] = [
  { value: "blue", nome: "Azul", desc: "A cor de sistema da Microsoft. É a padrão.",
    rampa: { 20: "206.3 75% 12.5%", 40: "205.6 77.4% 20.8%", 60: "206.9 80.6% 30.4%", 70: "208.4 81.1% 35.3%", 80: "207.9 85.3% 40%", 90: "209 73.4% 51.4%", 100: "210 89.7% 62%", 110: "210.2 88% 67.3%", 120: "210 88.9% 71.8%", 140: "210.9 87.5% 84.3%", 160: "211.8 73.9% 95.5%" } },
  { value: "violet", nome: "Índigo", desc: "O tom do Microsoft Teams.",
    rampa: { 20: "240 22.3% 23.7%", 40: "238.7 29.1% 31%", 60: "237.7 36.2% 41.8%", 70: "238.2 39.1% 50.4%", 80: "237.8 49.1% 56.9%", 90: "238 74.7% 69%", 100: "236.9 85.5% 72.9%", 110: "235.8 86.3% 77.1%", 120: "234.8 88.9% 82.4%", 140: "233.2 84.1% 87.6%", 160: "230 64.3% 94.5%" } },
  { value: "emerald", nome: "Verde", desc: "Calmo, próximo do Excel.",
    rampa: { 20: "117.8 52.9% 10%", 40: "117.3 52.9% 16.7%", 60: "118.3 60.7% 22.9%", 70: "119.3 71.2% 24.5%", 80: "120 78.3% 27.1%", 90: "118.9 57.1% 37.5%", 100: "117.7 42% 48%", 110: "116.6 38.3% 55.5%", 120: "115.9 37.8% 61.6%", 140: "114.1 36.9% 78.2%", 160: "114 33.3% 94.1%" } },
  { value: "teal", nome: "Verde-azulado", desc: "Frio, entre o verde e o azul.",
    rampa: { 20: "182.1 58.3% 9.4%", 40: "181.3 60% 15.7%", 60: "182.1 84.3% 20%", 70: "181.7 98.1% 21%", 80: "182 100% 23.9%", 90: "182.2 80.7% 32.5%", 100: "182.1 47.9% 45.9%", 110: "182 37.9% 54.5%", 120: "181.6 36.7% 61%", 140: "181.6 33.9% 78%", 160: "180 29% 93.9%" } },
  { value: "orange", nome: "Laranja", desc: "Quente, para quem quer destaque.",
    rampa: { 20: "17.9 70.1% 13.1%", 40: "18 71.4% 22%", 60: "20.2 84.2% 29.8%", 70: "22 100% 31.6%", 80: "22.2 100% 36.1%", 90: "20.3 81.1% 47.8%", 100: "18.2 90.2% 59.8%", 110: "17.3 90.7% 66.3%", 120: "17.1 94.5% 71.6%", 140: "16.4 97.5% 84.5%", 160: "15.8 82.6% 95.5%" } },
  { value: "rose", nome: "Rosa", desc: "Viva, com bastante contraste.",
    rampa: { 20: "330 56.4% 15.3%", 40: "328.8 58.1% 25.3%", 60: "327.2 65.7% 35.5%", 70: "325.7 73.9% 39%", 80: "324.7 79.4% 43.7%", 90: "326.9 82.8% 56.7%", 100: "329.8 100% 68.4%", 110: "331.8 100% 73.7%", 120: "332.9 100% 77.8%", 140: "335.4 100% 88%", 160: "337.5 88.9% 96.5%" } },
];

export function corDeDestaque(valor: string | null | undefined) {
  return CORES_DE_DESTAQUE.find((c) => c.value === valor) ?? CORES_DE_DESTAQUE[0];
}

/** `{ "--marca-80": "207.9 85.3% 40%", … }`: o que muda na raiz ao trocar de cor. Aceita o nome ou `#rrggbb`. */
export function tokensDaCor(valor: string): Record<string, string> {
  const rampa = valor.startsWith("#") ? rampaDaCor(valor) : corDeDestaque(valor).rampa;
  return Object.fromEntries(DEGRAUS_DA_MARCA.map((d) => [`--marca-${d}`, rampa[d]]));
}

/** Matiz, saturação e luminosidade (0–360, 0–100, 0–100) de um RGB de 0 a 255. */
export function hslDeRgb(r: number, g: number, b: number): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255], max = Math.max(x, y, z), min = Math.min(x, y, z), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l * 100];
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, (d / (1 - Math.abs(2 * l - 1))) * 100, l * 100];
}

/** Quanto a cor clareia a tela, de 0 a 1. É o que decide o contraste. */
function luminancia(h: number, s: number, l: number): number {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const canal = (n: number) => {
    const k = (n + h / 30) % 12, c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(0) + 0.7152 * canal(8) + 0.0722 * canal(4);
}

/**
 * A rampa a partir da cor da empresa. Cada degrau fica com o matiz dela e a MESMA luminância do degrau
 * azul: qualquer cor, até amarelo ou cinza, sai com o contraste já conferido, nos dois temas.
 */
export function rampaDaCor(hex: string): Rampa {
  const n = parseInt(hex.slice(1), 16), [h, sat] = hslDeRgb(n >> 16, (n >> 8) & 255, n & 255);
  const azul = CORES_DE_DESTAQUE[0].rampa;
  return Object.fromEntries(DEGRAUS_DA_MARCA.map((d) => {
    const [ah, as, al] = azul[d].match(/[\d.]+/g)!.map(Number), alvo = luminancia(ah, as, al);
    // Amarelo escurecido vira oliva; puxado para o laranja, vira âmbar.
    const matiz = h > 38 && h < 70 && d <= 90 ? Math.max(34, h - 14) : h, s = Math.min(100, (as * sat) / 85);
    let baixo = 0, alto = 100;
    for (let i = 0; i < 20; i++) { const meio = (baixo + alto) / 2; if (luminancia(matiz, s, meio) < alvo) baixo = meio; else alto = meio; }
    return [d, `${matiz.toFixed(1)} ${s.toFixed(1)}% ${baixo.toFixed(1)}%`];
  })) as Rampa;
}
