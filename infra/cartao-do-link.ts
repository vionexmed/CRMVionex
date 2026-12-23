/**
 * O cartão que o WhatsApp mostra quando alguém cola o link de um orçamento: o nome da EMPRESA e o
 * título, no lugar dos dados do CRM. O WhatsApp não roda a página, só lê o começo do HTML, então
 * quem hospeda o site escreve as etiquetas antes de responder. Vale na Vercel e na Cloudflare.
 */
export const LEITORES_DE_LINK = /WhatsApp|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|SkypeUriPreview/i;

export type DadosDoCartao = { empresa?: string | null; titulo?: string | null; numero?: number; logo?: string };

/** O texto foi digitado por alguém e vai para dentro do HTML. */
const seguro = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function comCartao(html: string, d: DadosDoCartao): string {
  if (!d.empresa) return html;
  const titulo = seguro(`Orçamento de ${d.empresa}`), texto = seguro(d.titulo || "Toque para ver os itens e responder.");
  const logo = d.logo && /^https:\/\//.test(d.logo) ? seguro(d.logo) : "";
  const novas = [
    `<title>${titulo}</title>`, `<meta name="description" content="${texto}">`, '<meta name="robots" content="noindex">',
    '<meta property="og:type" content="website">', `<meta property="og:site_name" content="${seguro(d.empresa)}">`,
    `<meta property="og:title" content="${titulo}">`, `<meta property="og:description" content="${texto}">`,
    ...(logo ? [`<meta property="og:image" content="${logo}">`] : []), '<meta name="twitter:card" content="summary">',
  ].join("\n    ");
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+(?:property="og:|name="(?:twitter:|description"|robots"))[^>]*>\s*/gi, "")
    .replace(/<head([^>]*)>/i, (tudo) => `${tudo}\n    ${novas}`);
}

/** Pede só o que vai no cartão: não conta como visita do cliente. Se falhar, a página sai como é. */
export async function cartaoDoLink(html: string, funcoes: string, token: string): Promise<string> {
  try {
    const r = await fetch(`${funcoes}/orcamento-publico?so=cartao&token=${encodeURIComponent(token)}`);
    return r.ok ? comCartao(html, (await r.json()) as DadosDoCartao) : html;
  } catch {
    return html;
  }
}
