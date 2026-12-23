/** O assunto da resposta: "Re:" uma vez só. */
export function assuntoDaResposta(assunto: string | null): string {
  const a = assunto?.trim();
  if (!a) return "Re: sua mensagem";
  return /^re:/i.test(a) ? a : `Re: ${a}`;
}

const INICIO_DA_CITACAO = [
  /^\s*(em|on)\s.{5,120}\s(escreveu|wrote)\s*:\s*$/im,
  /^\s*-{2,}\s*(mensagem original|original message|mensagem encaminhada|forwarded message)\s*-{2,}\s*$/im,
  /^_{10,}\s*$/m,
];

/** O que a pessoa escreveu, com quebras de linha e sem o histórico citado embaixo. */
export function corpoEmTexto(html: string | null): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, head, title, .gmail_quote, blockquote, #divRplyFwdMsg, #divRplyFwdMsg ~ *").forEach((n) => n.remove());
  doc.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  doc.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6").forEach((n) => n.append("\n"));
  let texto = (doc.body.textContent ?? "").replace(/\u00a0/g, " ");
  for (const re of INICIO_DA_CITACAO) {
    const i = texto.search(re);
    if (i > 0) texto = texto.slice(0, i);
  }
  return texto.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
