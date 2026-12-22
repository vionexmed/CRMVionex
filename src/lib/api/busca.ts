/**
 * A busca por texto no banco, igual em Contatos, na busca global e na lista de negócios.
 *
 * Por PALAVRA, e não pelo termo inteiro: nome e sobrenome moram em colunas separadas, e
 * "Ana Moraes" procurado inteiro em cada uma não achava ninguém.
 */

/** `imatch` evita o apelido `*` do LIKE. Escapa a expressão e depois a string do PostgREST. */
const literal = (s: string) => JSON.stringify(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const palavrasDe = (termo: string) => termo.trim().slice(0, 200).split(/\s+/).filter(Boolean).slice(0, 8);

/** Os dígitos do termo quando ele é um telefone (inteiro ou em parte), sem o 55 do país. */
function telefoneDo(termo: string): string | null {
  if (!/^[\d\s()+.-]+$/.test(termo)) return null;
  const d = termo.replace(/\D/g, "");
  if (d.length < 4) return null;
  return d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
}

/**
 * Um texto por palavra, cada um para um `.or()`: todos precisam casar, cada palavra em
 * qualquer um dos campos. Com `telefone`, um número casa seja qual for a pontuação gravada.
 */
export function filtrosPorPalavra(campos: readonly string[], termo: string, telefone?: string): string[] {
  const digitos = telefone ? telefoneDo(termo) : null;
  if (digitos) {
    const numero = `${telefone}.imatch.${JSON.stringify(digitos.split("").join("\\D*"))}`;
    return [[numero, ...campos.map((c) => `${c}.imatch.${literal(termo.trim())}`)].join(",")];
  }
  return palavrasDe(termo).map((p) => campos.map((c) => `${c}.imatch.${literal(p)}`).join(","));
}

/** Todas as palavras no MESMO campo, para entrar num `or` com outras condições. */
export function todasAsPalavrasEm(campo: string, termo: string): string {
  return `and(${palavrasDe(termo).map((p) => `${campo}.imatch.${literal(p)}`).join(",")})`;
}
