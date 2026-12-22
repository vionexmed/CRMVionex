export const contar = (n: number) => Array.from({ length: n }, (_, i) => i);
const LARGURAS = ["62%", "48%", "74%", "56%", "68%", "44%", "58%", "78%"];
export const largura = (i: number, k = 0) => LARGURAS[(i * 3 + k * 5) % LARGURAS.length];
