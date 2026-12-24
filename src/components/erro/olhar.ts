/** Vira os olhos do personagem para um ponto da janela. O CSS lê `--olho-x` e `--olho-y`, de -1 a 1. */
export function olhar(el: HTMLElement, x: number, y: number, giro = 0) {
  const r = el.getBoundingClientRect(), dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
  const angulo = Math.atan2(dy, dx) - giro, forca = Math.min(1, Math.hypot(dx, dy) / 120);
  el.style.setProperty("--olho-x", String(Math.cos(angulo) * forca));
  el.style.setProperty("--olho-y", String(Math.sin(angulo) * forca));
}

export const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
