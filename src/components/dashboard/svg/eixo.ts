/** Um teto "redondo" para o eixo: 21 vira 25, 340 vira 400. As marcas vão de `passo` em `passo`. */
export function tetoDoEixo(max: number): { teto: number; passo: number } {
  if (max <= 0) return { teto: 4, passo: 1 };
  const bruto = max / 5;
  const ordem = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * ordem).find((p) => p >= bruto) ?? 10 * ordem;
  const passoInteiro = Math.max(1, Math.round(passo));
  return { teto: Math.ceil(max / passoInteiro) * passoInteiro, passo: passoInteiro };
}
