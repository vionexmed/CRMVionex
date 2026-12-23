/** Pix copia e cola (BR Code estático do Banco Central) e a chave de quem recebe. */

export type TipoDeChave = "cpf_cnpj" | "email" | "telefone" | "aleatoria";
export type Recebimento = { tipo: TipoDeChave; chave: string; nome: string };

export const soDigitos = (s: string) => s.replace(/\D/g, "");

const dv = (base: string, pesoMaximo: number) => {
  let soma = 0, peso = 2;
  for (let i = base.length - 1; i >= 0; i--) { soma += Number(base[i]) * peso; peso = peso === pesoMaximo ? 2 : peso + 1; }
  const resto = soma % 11;
  return resto < 2 ? "0" : String(11 - resto);
};

/** CPF (11 dígitos) ou CNPJ (14), pelos dígitos verificadores. */
export function documentoValido(s: string): boolean {
  const d = soDigitos(s);
  if (/^(\d)\1+$/.test(d) || (d.length !== 11 && d.length !== 14)) return false;
  const base = d.slice(0, -2), maximo = d.length === 11 ? 11 : 9;
  const primeiro = dv(base, maximo);
  return d.endsWith(primeiro + dv(base + primeiro, maximo));
}

export function formatarDocumento(s: string): string {
  const d = soDigitos(s).slice(0, 14);
  return d.length <= 11
    ? d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/(\.\d{3})(\d{1,2})$/, "$1-$2")
    : d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2}).*/, "$1.$2.$3/$4-$5").replace(/-$/, "");
}

/** O link pode ser encaminhado: na página, só dá para reconhecer o próprio documento. */
export const documentoOculto = (s: string): string => {
  const d = soDigitos(s);
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : d.length === 14 ? `**.${d.slice(2, 5)}.${d.slice(5, 8)}/****-**` : "";
};

/** A chave no formato que o Banco Central espera, ou `null` se não fecha com o tipo escolhido. */
export function normalizarChave(tipo: unknown, chave: unknown): string | null {
  const c = typeof chave === "string" ? chave.trim() : "";
  if (tipo === "cpf_cnpj") return documentoValido(c) ? soDigitos(c) : null;
  if (tipo === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) && c.length <= 77 ? c.toLowerCase() : null;
  if (tipo === "aleatoria") return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(c) ? c.toLowerCase() : null;
  if (tipo === "telefone") {
    const d = soDigitos(c).replace(/^55(?=\d{10,11}$)/, "");
    return /^[1-9]\d{9,10}$/.test(d) ? `+55${d}` : null;
  }
  return null;
}

/** O que a empresa cadastrou em `settings.recebimento`, só se der para receber com isso. */
export function recebimentoDeSettings(settings: unknown): Recebimento | null {
  const r = (settings as { recebimento?: Record<string, unknown> } | null)?.recebimento;
  const chave = normalizarChave(r?.tipo, r?.chave);
  const nome = typeof r?.nome === "string" ? r.nome.trim() : "";
  return chave && nome ? { tipo: r!.tipo as TipoDeChave, chave, nome } : null;
}

const semAcento = (s: string, max: number) => s.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;

/** CRC-16/CCITT-FALSE, o que fecha o código. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function pixCopiaECola({ chave, nome, valor, identificador }: { chave: string; nome: string; valor?: number; identificador?: string }): string {
  const corpo = campo("00", "01")
    + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave))
    + campo("52", "0000") + campo("53", "986") + (valor ? campo("54", valor.toFixed(2)) : "") + campo("58", "BR")
    + campo("59", semAcento(nome, 25) || "RECEBEDOR") + campo("60", "BRASIL")
    + campo("62", campo("05", (identificador ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) + "6304";
  return corpo + crc16(corpo);
}
