/** O texto de um e-mail escrito no CRM: variáveis e a passagem de texto para HTML. */

export const VARIAVEIS_DO_EMAIL = [
  { codigo: "{{primeiro_nome}}", rotulo: "Primeiro nome" },
  { codigo: "{{sobrenome}}", rotulo: "Sobrenome" },
  { codigo: "{{empresa}}", rotulo: "Empresa" },
  { codigo: "{{email}}", rotulo: "E-mail" },
  { codigo: "{{dono_nome}}", rotulo: "Seu nome" },
] as const;

export type DadosDasVariaveis = Partial<Record<"primeiro_nome" | "sobrenome" | "empresa" | "email" | "dono_nome", string | null>>;

/** Troca o que se conhece e deixa o resto como está. */
export const preencherVariaveis = (texto: string, dados: DadosDasVariaveis) =>
  texto.replace(/\{\{(\w+)\}\}/g, (inteiro, chave: string) => dados[chave as keyof DadosDasVariaveis] || inteiro);

/** As que ficaram sem valor. Sair assim entrega "Olá, {{primeiro_nome}}" ao cliente. */
export const variaveisSobrando = (texto: string): string[] => [...new Set(texto.match(/\{\{\w+\}\}/g) ?? [])];

const pareceHtml = (s: string) => /<\/?[a-z][\s\S]*>/i.test(s);
const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Um modelo que já é HTML passa intacto; o resto é texto digitado. */
export const paraHtml = (texto: string) => (pareceHtml(texto) ? texto : textoParaHtml(texto));

/** Parágrafos e quebras de linha como foram digitados, com tudo escapado. */
export function textoParaHtml(texto: string): string {
  return texto.trim().replace(/\r\n/g, "\n").split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px 0;line-height:1.5">${p.replace(/[&<>"']/g, (c) => ESCAPES[c]).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

/** O caminho de volta, para o modelo entrar no campo como texto. HTML com mais que parágrafos fica como está. */
export function paraTexto(html: string): string {
  if (/<(?!\/?p\b|br\b)\/?[a-z]/i.test(html)) return html;
  return html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*/gi, "\n\n").replace(/<p[^>]*>/gi, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
}

export const separarEnderecos = (campo: string) => campo.split(/[,;]/).map((e) => e.trim()).filter(Boolean);
export const enderecoValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
