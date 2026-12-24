/**
 * Peças rígidas que caem, batem, giram e param. Cada uma é um polígono de pontos presos entre si
 * (Verlet), e a batida é a do eixo separador. Feita à mão porque a tela de erro não pode depender
 * de baixar mais nada: ela aparece justamente quando algo não veio.
 */
type Ponto = { x: number; y: number; ax: number; ay: number };
export type Corpo = { pontos: Ponto[]; ligas: [a: number, b: number, distancia: number][]; largura: number; altura: number };
/** Quem está na mão: o ponto da peça preso ao dedo. */
export type Pegada = { corpo: Corpo; ponto: number; x: number; y: number };

const GRAVIDADE = 0.55, AR = 0.992, VOLTAS = 10, QUIQUE = 0.28, RAPIDO = 48;

/** `redondo` corta as quinas: o quadrado vira bola e o retângulo comprido vira pílula. `topo` é a largura de cima pela da base: menos de 1 afina para cima, mais de 1 para baixo. */
export function criarCorpo(largura: number, altura: number, x: number, y: number, giro = 0, redondo = false, topo = 1): Corpo {
  const l = largura / 2, a = altura / 2, q = redondo ? Math.min(largura, altura) * 0.293 : 0, cima = l * Math.min(1, topo), base = l / Math.max(1, topo);
  const cantos: [number, number][] = q
    ? [[-l + q, -a], [l - q, -a], [l, -a + q], [l, a - q], [l - q, a], [-l + q, a], [-l, a - q], [-l, -a + q]]
    : [[-cima, -a], [cima, -a], [base, a], [-base, a]];
  const cos = Math.cos(giro), sen = Math.sin(giro);
  const pontos = cantos.map(([px, py]) => { const X = x + px * cos - py * sen, Y = y + px * sen + py * cos; return { x: X, y: Y, ax: X, ay: Y }; });
  const ligas: Corpo["ligas"] = [];
  for (let i = 0; i < pontos.length; i++) for (let j = i + 1; j < pontos.length; j++) ligas.push([i, j, Math.hypot(pontos[i].x - pontos[j].x, pontos[i].y - pontos[j].y)]);
  return { pontos, ligas, largura, altura };
}

export function lugarDe({ pontos }: Corpo) {
  let x = 0, y = 0;
  for (const p of pontos) { x += p.x; y += p.y; }
  // O primeiro lado nasce deitado: o ângulo dele é o giro da peça.
  return { x: x / pontos.length, y: y / pontos.length, giro: Math.atan2(pontos[1].y - pontos[0].y, pontos[1].x - pontos[0].x) };
}

const limitar = (v: number) => Math.max(-RAPIDO, Math.min(RAPIDO, v));

/** Um sexagésimo de segundo. */
export function passo(corpos: Corpo[], largura: number, altura: number, pegada: Pegada | null = null) {
  for (const c of corpos) for (const p of c.pontos) {
    const vx = limitar((p.x - p.ax) * AR), vy = limitar((p.y - p.ay) * AR + GRAVIDADE);
    p.ax = p.x; p.ay = p.y;
    p.x += vx; p.y += vy;
    if (p.y > altura && vy > 3) { p.y = altura; p.ay = altura + vy * QUIQUE; }
    if (vx < -3 && p.x < 0) { p.x = 0; p.ax = vx * QUIQUE; }
    if (vx > 3 && p.x > largura) { p.x = largura; p.ax = largura + vx * QUIQUE; }
  }
  for (let volta = 0; volta < VOLTAS; volta++) {
    if (pegada) {
      const p = pegada.corpo.pontos[pegada.ponto];
      p.x += (pegada.x - p.x) * 0.35; p.y += (pegada.y - p.y) * 0.35;
    }
    for (const c of corpos) {
      for (const [i, j, distancia] of c.ligas) {
        const a = c.pontos[i], b = c.pontos[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - distancia) / d / 2;
        a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
      }
      for (const p of c.pontos) {
        if (p.y > altura) { p.y = altura; p.ax += (p.x - p.ax) * 0.12; }
        if (p.x < 0) p.x = 0; else if (p.x > largura) p.x = largura;
      }
    }
    for (let i = 0; i < corpos.length; i++) for (let j = i + 1; j < corpos.length; j++) separar(corpos[i], corpos[j]);
  }
}

/** A pilha nunca para de tremer um centésimo de ponto. Está parada quando ninguém saiu do lugar desde a última olhada. */
export function parou(antes: ReturnType<typeof lugarDe>[], agora: ReturnType<typeof lugarDe>[]) {
  return antes.length === agora.length && agora.every((d, i) => Math.hypot(d.x - antes[i].x, d.y - antes[i].y) < 0.6 && Math.abs(Math.sin((d.giro - antes[i].giro) / 2)) < 0.006);
}

const projetar = (c: Corpo, nx: number, ny: number): [number, number] => {
  let min = Infinity, max = -Infinity;
  for (const p of c.pontos) { const v = p.x * nx + p.y * ny; if (v < min) min = v; if (v > max) max = v; }
  return [min, max];
};

/** Empurra as duas para fora uma da outra pelo caminho mais curto. */
function separar(a: Corpo, b: Corpo) {
  const alcance = (Math.hypot(a.largura, a.altura) + Math.hypot(b.largura, b.altura)) / 2, ca = lugarDe(a), cb = lugarDe(b);
  if (Math.abs(ca.x - cb.x) > alcance || Math.abs(ca.y - cb.y) > alcance) return;
  let fundo = Infinity, nx = 0, ny = 0, lado: [Ponto, Ponto] | null = null, doA = true;
  for (const [c, eDoA] of [[a, true], [b, false]] as const) {
    for (let i = 0; i < c.pontos.length; i++) {
      const p = c.pontos[i], q = c.pontos[(i + 1) % c.pontos.length], tam = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const x = (p.y - q.y) / tam, y = (q.x - p.x) / tam, [minA, maxA] = projetar(a, x, y), [minB, maxB] = projetar(b, x, y);
      const entra = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (entra <= 0) return;
      if (entra < fundo) { fundo = entra; nx = x; ny = y; lado = [p, q]; doA = eDoA; }
    }
  }
  if (!lado) return;
  const dono = doA ? ca : cb, outro = doA ? cb : ca, quina = doA ? b : a;
  if ((outro.x - dono.x) * nx + (outro.y - dono.y) * ny < 0) { nx = -nx; ny = -ny; }
  let v = quina.pontos[0], menor = Infinity;
  for (const p of quina.pontos) { const d = p.x * nx + p.y * ny; if (d < menor) { menor = d; v = p; } }
  const [e1, e2] = lado, ex = e2.x - e1.x, ey = e2.y - e1.y;
  const t = Math.max(0, Math.min(1, Math.abs(ex) > Math.abs(ey) ? (v.x - e1.x) / (ex || 1) : (v.y - e1.y) / (ey || 1)));
  const f = 1 / (t * t + (1 - t) * (1 - t)) / 2;
  v.x += nx * fundo / 2; v.y += ny * fundo / 2;
  e1.x -= nx * fundo * (1 - t) * f; e1.y -= ny * fundo * (1 - t) * f;
  e2.x -= nx * fundo * t * f; e2.y -= ny * fundo * t * f;
  // Atrito: sem ele a pilha escorrega para sempre.
  for (const p of [v, e1, e2]) { p.ax += (p.x - p.ax) * 0.06; p.ay += (p.y - p.ay) * 0.03; }
}
