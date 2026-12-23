/** O que `fluxo.ts` e `regras.ts` dividem: leitura segura do que foi gravado, relógio e texto. */
import type { Config } from "./regras.ts";

/** Ninguém recebe mais do que isto por dia sem uma pessoa entrar: dois robôs conversando não param sozinhos. */
export const MAXIMO_POR_DIA = 40;

export const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const mesmoTipo = <T,>(padrao: T, v: unknown): T => (typeof v === typeof padrao && Array.isArray(v) === Array.isArray(padrao) && !(typeof v === "number" && !Number.isFinite(v)) ? v as T : padrao);
/** Cada campo com o tipo do modelo; o que vier torto do banco vira o padrão. */
export const encaixar = <T extends object>(padrao: T, v: unknown): T => {
  const o = objeto(v);
  return Object.fromEntries(Object.entries(padrao).map(([k, p]) => [k, mesmoTipo(p, o[k])])) as T;
};
export const lista = <T extends object>(padrao: T, v: unknown, maximo: number): T[] => (Array.isArray(v) ? v.slice(0, maximo).map((x) => encaixar(padrao, x)) : []);
export const um = <T extends string>(v: T, opcoes: readonly T[]): T => (opcoes.includes(v) ? v : opcoes[0]);

// ---------- horário ----------
/** Dia da semana e minutos desde a meia-noite, no relógio da empresa. */
export function relogio(agora: Date, fuso: string): { dia: number; minutos: number } {
  const ler = (timeZone: string) => new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(agora);
  let partes: Intl.DateTimeFormatPart[];
  try { partes = ler(fuso); } catch { partes = ler("America/Sao_Paulo"); }
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return { dia: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p("weekday")), minutos: Number(p("hour")) * 60 + Number(p("minute")) };
}
const emMinutos = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + (b || 0); };

export function estaAberto(c: Pick<Config, "horario" | "fuso">, agora: Date): boolean {
  const { dia, minutos } = relogio(agora, c.fuso);
  const vale = (d: number, m: number) => {
    const h = c.horario[d];
    if (!h?.aberto) return false;
    const de = emMinutos(h.de), ate = emMinutos(h.ate);
    // "18:00 às 02:00" atravessa a meia-noite; "00:00 às 00:00" é o dia inteiro.
    return m >= de && m < (ate <= de ? ate + 1440 : ate);
  };
  return vale(dia, minutos) || vale((dia + 6) % 7, minutos + 1440);
}

// ---------- texto ----------
export const normalizar = (t: string) => ` ${t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Alguma das palavras, separadas por vírgula, aparece inteira no texto? "pessoa" não casa com "pessoal". Emoji também vale. */
export const contemPalavra = (texto: string, palavras: string) => {
  const t = normalizar(texto);
  return palavras.split(/[,;\n]/).some((p) => { const n = normalizar(p); return n.trim() ? t.includes(n) : p.trim() !== "" && texto.includes(p.trim()); });
};
/** `{nome}`, `{empresa}`, `{saudacao}` e o que as perguntas do fluxo guardaram, pelo nome dado a cada uma. */
export const VARIAVEIS = ["nome", "empresa", "saudacao"] as const;
export function preencher(texto: string, v: { nome: string; empresa: string; agora: Date; fuso: string; dados?: Record<string, string> }): string {
  const h = relogio(v.agora, v.fuso).minutos / 60;
  const valores: Record<string, string> = Object.fromEntries(Object.entries(v.dados ?? {}).map(([k, x]) => [normalizar(k), x]));
  valores[normalizar("nome")] = v.dados?.nome || v.nome;
  valores[normalizar("empresa")] = v.empresa;
  valores[normalizar("saudacao")] = h < 5 || h >= 18 ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde";
  // Sem o nome, "Olá, {nome}!" vira "Olá!", e não "Olá, !".
  return texto.replace(/(,?[ \t]*)\{([^{}\n]{1,60})\}/g, (_t, antes: string, k: string) => { const x = valores[normalizar(k)]; return x ? antes + x : ""; }).trim();
}
/** O primeiro nome, se for nome: o contato criado sem perfil se chama "WhatsApp +55…", "Instagram 1784…" ou "@perfil". */
export const primeiroNome = (nome: string | null | undefined) => { const n = (nome ?? "").trim().split(/\s+/).find((x) => /\p{L}/u.test(x)) ?? ""; return /[\d@]|^(whatsapp|instagram)$/i.test(n) ? "" : n; };
