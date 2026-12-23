/**
 * Endereço digitado por quem administra uma empresa, que o servidor vai chamar.
 *
 * A chamada sai de DENTRO da rede da plataforma. Sem filtro, apontar para o metadata do
 * provedor, localhost ou uma faixa privada transforma o CRM num scanner de rede interna.
 * Quem usa também passa `redirect: "error"`, senão um desvio fura a conferência.
 */
export function destinoPermitido(bruta: string, { http = false } = {}): boolean {
  let url: URL;
  try { url = new URL(bruta); } catch { return false; }
  if (url.protocol !== "https:" && !(http && url.protocol === "http:")) return false;
  if (url.username || url.password) return false;

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host === "localhost" || /\.(localhost|internal|local)$/.test(host)) return false;

  if (host.startsWith("[")) {
    const v6 = host.slice(1, -1);
    // `::` cobre loopback, "qualquer endereço" e IPv4 embutido (::ffff:127.0.0.1).
    return !(v6.startsWith("::") || v6.startsWith("64:ff9b") || /^f[cde]/.test(v6));
  }
  // `new URL` já normaliza 0x7f.1 e 2130706433 para quatro números.
  const v4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  return true;
}
