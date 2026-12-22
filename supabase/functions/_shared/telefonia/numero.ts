/**
 * O número como se disca, com `+` e país. O cadastro tem de tudo: "(11) 98888-7777", "0 11 …",
 * e o do WhatsApp, que omite o nono dígito de celular antigo ("55 11 8765-4321").
 */
export function paraDiscar(telefone: string | null | undefined): string | null {
  const texto = (telefone ?? "").split("@")[0].trim();
  const digitos = texto.replace(/\D/g, "").replace(/^0+/, "");
  const doBrasil = !texto.startsWith("+") && (digitos.length === 10 || digitos.length === 11);
  const n = doBrasil ? `55${digitos}` : digitos;
  if (/^55\d{2}[6-9]\d{7}$/.test(n)) return `+${n.slice(0, 4)}9${n.slice(4)}`;
  if (n.startsWith("55")) return /^55\d{10,11}$/.test(n) ? `+${n}` : null;
  // Curto e sem `+` é número brasileiro sem DDD: discado assim, "98888-7777" chamaria o Irã.
  if (!texto.startsWith("+") && n.length < 12) return null;
  return /^[1-9]\d{8,14}$/.test(n) ? `+${n}` : null;
}
