import { hslDeRgb } from "@/lib/cores-de-destaque";
import { SEM_MARCA, type Marca } from "../../supabase/functions/_shared/marca";

export { marcaDeSettings, SEM_MARCA, type Marca } from "../../supabase/functions/_shared/marca";

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/**
 * O que a imagem diz: onde a logo está (sem a sobra transparente), as cores dela, se é larga e se é
 * clara. Recebe os pixels RGBA, para ser testável sem navegador.
 */
export function lerLogo(px: ArrayLike<number>, largura: number, altura: number) {
  const FATIAS = 24;
  const fatias = Array.from({ length: FATIAS }, () => ({ peso: 0, r: 0, g: 0, b: 0 }));
  let x0 = largura, y0 = altura, x1 = -1, y1 = -1, opacos = 0, claros = 0, neutros = 0;
  for (let y = 0; y < altura; y++) for (let x = 0; x < largura; x++) {
    const i = (y * largura + x) * 4, [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
    if (a < 24) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (a < 128) continue;
    opacos++;
    if ((r * 299 + g * 587 + b * 114) / 1000 > 200) claros++;
    const [h, s, l] = hslDeRgb(r, g, b);
    // Branco, preto e cinza não são a cor de ninguém: só contam se não houver outra.
    if (s < 20 || l < 8 || l > 94) { neutros++; continue; }
    const f = fatias[Math.floor(h / (360 / FATIAS)) % FATIAS], peso = s / 100;
    f.peso += peso; f.r += r * peso; f.g += g * peso; f.b += b * peso;
  }
  if (x1 < 0) return null;
  const caixa = { x: x0, y: y0, largura: x1 - x0 + 1, altura: y1 - y0 + 1 };
  const total = fatias.reduce((t, f) => t + f.peso, 0);
  const vizinha = (a: number, b: number) => Math.min(Math.abs(a - b), FATIAS - Math.abs(a - b)) <= 1;
  const fortes: number[] = [];
  for (const i of fatias.map((_, k) => k).sort((a, b) => fatias[b].peso - fatias[a].peso)) {
    // Fatia vizinha é a mesma cor na borda, ou o degradê dela.
    if (fortes.length < 4 && total > 0 && fatias[i].peso > total * 0.05 && !fortes.some((k) => vizinha(i, k))) fortes.push(i);
  }
  const cores = total > opacos * 0.02 ? fortes.map((i) => { const f = fatias[i]; return hex(f.r / f.peso, f.g / f.peso, f.b / f.peso); }) : [];
  const vazado = opacos < largura * altura * 0.95;
  return { caixa, cores: cores.length || !neutros ? cores : ["#404040"], larga: caixa.largura > caixa.altura * 1.7, clara: vazado && claros > opacos * 0.6 };
}

const MAIOR_LADO = 640;

/** Recorta, reduz e troca por PNG (inclusive o SVG, que assim não leva código junto). */
export async function prepararLogo(arquivo: File): Promise<{ imagem: Blob; marca: Omit<Marca, "logo"> }> {
  const origem = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = origem;
    await img.decode().catch(() => { throw { message: "Este arquivo não abre como imagem. Use PNG, JPG ou SVG." }; });
    const [w, h] = [img.naturalWidth || 600, img.naturalHeight || 300];
    // SVG pequeno é ampliado sem perder nada; foto pequena, não.
    const escala = arquivo.type === "image/svg+xml" ? MAIOR_LADO / Math.max(w, h) : Math.min(1, MAIOR_LADO / Math.max(w, h));
    const tela = document.createElement("canvas");
    tela.width = Math.max(1, Math.round(w * escala)); tela.height = Math.max(1, Math.round(h * escala));
    const lapis = tela.getContext("2d", { willReadFrequently: true })!;
    lapis.drawImage(img, 0, 0, tela.width, tela.height);
    const lida = lerLogo(lapis.getImageData(0, 0, tela.width, tela.height).data, tela.width, tela.height);
    if (!lida) throw { message: "A imagem está vazia." };
    const { caixa, cores, larga, clara } = lida;
    const saida = document.createElement("canvas");
    saida.width = caixa.largura; saida.height = caixa.altura;
    saida.getContext("2d")!.drawImage(tela, -caixa.x, -caixa.y);
    const imagem = await new Promise<Blob | null>((ok) => saida.toBlob(ok, "image/png"));
    if (!imagem) throw { message: "Não foi possível ler a imagem." };
    return { imagem, marca: { cor: cores[0] ?? "", cores, larga, clara } };
  } finally { URL.revokeObjectURL(origem); }
}

/*
 * A última marca de cada pessoa fica no aparelho: ao abrir, o CRM já nasce com o visual da empresa,
 * sem passar pelo azul. Sai junto com o resto quando a conta sai.
 */
const PREFIXO = "vx:marca:";
export type MarcaGuardada = { nome: string; marca: Marca };
export function guardarMarca(usuario: string, m: MarcaGuardada) { try { localStorage.setItem(PREFIXO + usuario, JSON.stringify(m)); } catch { /* sem armazenamento */ } }
export function marcaGuardada(usuario: string | undefined): MarcaGuardada {
  try {
    const m = JSON.parse(localStorage.getItem(PREFIXO + usuario) ?? "null");
    if (m && typeof m.nome === "string") return { nome: m.nome, marca: { ...SEM_MARCA, ...m.marca } };
  } catch { /* sem armazenamento */ }
  return { nome: "", marca: SEM_MARCA };
}
export function limparMarca() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIXO)) localStorage.removeItem(k); } catch { /* sem armazenamento */ } }
