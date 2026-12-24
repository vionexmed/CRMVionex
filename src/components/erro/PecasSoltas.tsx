import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { criarCorpo, lugarDe, parou, passo, type Corpo, type Pegada } from "./fisica";
import { olhar, semMovimento } from "./olhar";
import { falaDe, sortear, type Peca } from "./pecas";
import { NO_AR } from "./personagens";

export type Arrumacao = { arrumar: () => Promise<void> };

const QUADRO_MS = 1000 / 60, VOLTA_MS = 560;
/** Depois disto a pilha fica como está, mesmo que ainda trema. */
const LIMITE_DE_QUADROS = 900;
const FALA_MS = 2200, TONTO_MS = 1700;
/** Bola se apruma como joão-bobo: rosto de cabeça para baixo não olha para ninguém. */
const apruma = (p: Peca) => !!p.redonda && Math.abs(p.l / p.a - 1) < 0.13;
const transformar = (x: number, y: number, giro: number, l: number, a: number) => `translate(${x - l / 2}px, ${y - a / 2}px) rotate(${giro}rad)`;

/**
 * As peças caem no chão do lugar em que estão, e dá para pegar e jogar. É cenário: o leitor de tela
 * passa reto. Só entram as que cabem embaixo de `livreApartirDe`, onde o texto acaba.
 */
export const PecasSoltas = forwardRef<Arrumacao, { pecas: Peca[]; livreApartirDe: () => number }>(function PecasSoltas({ pecas, livreApartirDe }, ref) {
  const palco = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const corpos = useRef<Corpo[]>([]);
  const acordar = useRef<() => void>(() => {});
  const parar = useRef<() => void>(() => {});
  const mao = useRef<Pegada | null>(null);
  const toque = useRef<{ i: number; x: number; y: number; quando: number } | null>(null);
  const balao = useRef<HTMLDivElement>(null);
  const quemFala = useRef(-1);
  const [fala, setFala] = useState<{ texto: string; n: number } | null>(null);
  const [cabem, setCabem] = useState<{ quantas: number; escala: number } | null>(null);

  useLayoutEffect(() => {
    const el = palco.current;
    if (!el?.clientWidth) return;
    const { clientWidth: l, clientHeight: a } = el, escala = l < 480 ? 0.8 : l > 900 ? 1.25 : 1;
    let sobra = l * Math.max(90, a - livreApartirDe()) * (l < 480 ? 0.5 : 0.6), quantas = 0;
    while (quantas < pecas.length && (sobra -= pecas[quantas].l * pecas[quantas].a * escala * escala) > 0) quantas++;
    setCabem({ quantas, escala });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao aparecer: a pilha não se refaz por causa de um texto
  }, []);

  useEffect(() => {
    const el = palco.current;
    if (!el || !cabem) return;
    const quieto = semMovimento(), { escala } = cabem;
    let largura = el.clientWidth, altura = el.clientHeight, quadro = 0, antes = 0, sobra = 0, contados = 0;
    corpos.current = pecas.slice(0, cabem.quantas).map((p, i) => criarCorpo(p.l * escala, p.a * escala, largura * (p.onde ?? 0.12 + 0.76 * ((i * 0.618 + 0.3) % 1)), -80 - i * 72, (((i * 0.37) % 1) - 0.5) * (p.onde || p.quem ? 0.2 : 0.9), p.redonda, p.topo));
    const aprumo = corpos.current.map(() => ({ ultimo: null as number | null, mostrado: 0 }));
    let olhada = corpos.current.map(lugarDe);
    const relogios = new Set<number>();
    const depois = (ms: number, fazer: () => void) => { const t = window.setTimeout(() => { relogios.delete(t); fazer(); }, ms); relogios.add(t); };
    const acompanharFala = () => {
      const c = corpos.current[quemFala.current], b = balao.current;
      if (!c || !b) return;
      const folga = Math.min(largura / 2, b.offsetWidth / 2 + 8), topo = Math.min(...c.pontos.map((p) => p.y));
      b.style.transform = `translate(${Math.max(folga, Math.min(largura - folga, lugarDe(c).x))}px, ${Math.max(44, topo - 8)}px) translate(-50%, -100%)`;
    };
    let vezes = 0;
    const falar = (i: number, texto: string) => {
      const n = ++vezes;
      quemFala.current = i;
      setFala({ texto, n });
      depois(FALA_MS, () => setFala((f) => (f?.n === n ? null : f)));
    };
    const pular = (i: number, forca: number) => {
      const lado = Math.random() * 2 - 1;
      corpos.current[i]?.pontos.forEach((p, k, todos) => { p.ay = p.y + forca + (k < todos.length / 2 ? lado : -lado); p.ax = p.x + lado; });
      acordar.current();
    };
    const desenhar = () => { corpos.current.forEach((c, i) => {
      const e = els.current[i], p = pecas[i], d = lugarDe(c), z = aprumo[i];
      if (!e) return;
      let giro = d.giro;
      if (apruma(p)) {
        const andou = z.ultimo === null ? d.giro : Math.atan2(Math.sin(d.giro - z.ultimo), Math.cos(d.giro - z.ultimo));
        z.ultimo = d.giro;
        giro = z.mostrado = (z.mostrado + andou) * 0.94;
      }
      e.style.transform = transformar(d.x, d.y, giro, c.largura, c.altura);
      e.style.visibility = "visible";
    }); acompanharFala(); };
    const andar = (agora: number) => {
      quadro = 0;
      sobra = Math.min(sobra + (antes ? agora - antes : QUADRO_MS), 5 * QUADRO_MS);
      antes = agora;
      for (; sobra >= QUADRO_MS; sobra -= QUADRO_MS) { passo(corpos.current, largura, altura, mao.current); contados++; }
      desenhar();
      if (contados % 20 < 1 || contados > LIMITE_DE_QUADROS) {
        const atual = corpos.current.map(lugarDe);
        if (!mao.current && contados > 30 && (contados > LIMITE_DE_QUADROS || parou(olhada, atual))) { antes = 0; return; }
        olhada = atual;
      }
      quadro = requestAnimationFrame(andar);
    };
    parar.current = () => { cancelAnimationFrame(quadro); quadro = 0; };
    acordar.current = () => { contados = 0; if (!quadro) { antes = 0; quadro = requestAnimationFrame(andar); } };
    if (quieto) { for (let i = 0; i < 700; i++) passo(corpos.current, largura, altura); desenhar(); } else acordar.current();

    const tamanho = new ResizeObserver(() => {
      if (el.clientWidth === largura && el.clientHeight === altura) return;
      largura = el.clientWidth; altura = el.clientHeight;
      acordar.current();
    });
    tamanho.observe(el);
    const aoMover = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (mao.current) { mao.current.x = e.clientX - r.left; mao.current.y = e.clientY - r.top; }
      corpos.current.forEach((c, i) => { const x = els.current[i]; if (x && pecas[i].quem) olhar(x, e.clientX, e.clientY, apruma(pecas[i]) ? 0 : lugarDe(c).giro); });
    };
    const soltar = (e: PointerEvent) => {
      const t = toque.current, solta = mao.current;
      mao.current = null; toque.current = null;
      els.current.forEach((x) => x?.removeAttribute("data-na-mao"));
      if (!t || !solta) return;
      const { quem } = pecas[t.i], el = els.current[t.i], p = solta.corpo.pontos[solta.ponto];
      // Só encostou: ele pula e responde. Foi jogado: voa de susto e fica tonto.
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 8 && e.timeStamp - t.quando < 400) { pular(t.i, 10); if (quem) falar(t.i, falaDe(quem)); }
      else if (quem && el && Math.hypot(p.x - p.ax, p.y - p.ay) > 9) {
        el.setAttribute("data-tonto", "");
        depois(TONTO_MS, () => el.removeAttribute("data-tonto"));
        falar(t.i, sortear(NO_AR)[0]);
      }
    };
    // Sem ninguém mexer, de vez em quando um deles se manifesta. Poucas vezes: é graça, não insistência.
    const turma = sortear(corpos.current.flatMap((_, i) => (pecas[i].quem ? [i] : []))).slice(0, 5);
    if (!quieto) turma.forEach((i, vez) => depois(2600 + vez * 5200, () => {
      const { quem } = pecas[i];
      if (!quem || mao.current || document.hidden) return;
      pular(i, 7); falar(i, falaDe(quem));
    }));
    window.addEventListener("pointermove", aoMover, { passive: true });
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
    return () => {
      parar.current();
      relogios.forEach((t) => window.clearTimeout(t));
      tamanho.disconnect();
      window.removeEventListener("pointermove", aoMover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
    };
  }, [cabem, pecas]);

  const pegar = (i: number) => (e: React.PointerEvent) => {
    const el = palco.current, corpo = corpos.current[i];
    if (!el || !corpo || e.button) return;
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    // Toque prende o ponteiro na peça; solto, ele segue valendo fora dela.
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    const longe = corpo.pontos.map((p) => Math.hypot(p.x - x, p.y - y));
    toque.current = { i, x: e.clientX, y: e.clientY, quando: e.timeStamp };
    mao.current = { corpo, ponto: longe.indexOf(Math.min(...longe)), x, y };
    els.current[i]?.setAttribute("data-na-mao", "");
    acordar.current();
  };

  useImperativeHandle(ref, () => ({
    /** Cada peça volta para uma fileira, endireitada. É a tela se levantando. */
    arrumar: async () => {
      const el = palco.current;
      if (!el || !corpos.current.length || semMovimento()) return;
      parar.current();
      setFala(null);
      const VAO = 12, max = Math.min(el.clientWidth - 24, 620), fileiras: { itens: number[]; l: number; a: number }[] = [];
      corpos.current.forEach((c, i) => {
        const f = fileiras.at(-1);
        if (!f || f.l + VAO + c.largura > max) fileiras.push({ itens: [i], l: c.largura, a: c.altura });
        else { f.itens.push(i); f.l += VAO + c.largura; f.a = Math.max(f.a, c.altura); }
      });
      const total = fileiras.reduce((s, f) => s + f.a + VAO, -VAO), topo = livreApartirDe();
      let y = Math.max(topo + 16, topo + (el.clientHeight - topo - total) / 2), n = 0;
      for (const f of fileiras) {
        let x = (el.clientWidth - f.l) / 2;
        for (const i of f.itens) {
          const c = corpos.current[i], e = els.current[i];
          if (e) {
            e.style.transition = `transform ${VOLTA_MS - 160}ms cubic-bezier(0.3, 1.4, 0.5, 1) ${n++ * 12}ms`;
            e.style.transform = transformar(x + c.largura / 2, y + f.a / 2, 0, c.largura, c.altura);
          }
          x += c.largura + VAO;
        }
        y += f.a + VAO;
      }
      await new Promise((r) => setTimeout(r, VOLTA_MS + 160));
    },
  }), [livreApartirDe]);

  return (
    <div ref={palco} aria-hidden="true" className="vx-pecas absolute inset-0 -z-10 select-none overflow-hidden">
      {cabem && pecas.slice(0, cabem.quantas).map((p, i) => (
        <div key={i} ref={(e) => { els.current[i] = e; }} onPointerDown={pegar(i)} className="vx-peca invisible absolute left-0 top-0 cursor-grab touch-none" style={{ width: p.l * cabem.escala, height: p.a * cabem.escala }}>
          <div className="origin-top-left" style={{ width: p.l, height: p.a, transform: cabem.escala === 1 ? undefined : `scale(${cabem.escala})` }}>{p.desenho}</div>
        </div>
      ))}
      {fala && <div ref={balao} className="absolute left-0 top-0 z-10"><span key={fala.n} className="vx-fala">{fala.texto}</span></div>}
    </div>
  );
});
