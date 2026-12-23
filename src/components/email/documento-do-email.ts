import DOMPurify from "dompurify";

/** O HTML de fora sem nada que rode, peça dados ou troque o endereço da página. */
export const emailLimpo = (html: string) => DOMPurify.sanitize(html, {
  FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "input", "button", "base", "meta", "link"],
});

/**
 * A página que mostra um e-mail. É sempre clara, porque é para isso que o remetente a desenhou.
 * Nada flutua: o que é `fixed` ou `absolute` sai da conta da altura, e a mensagem aparecia cortada.
 */
export const documentoDoEmail = (html: string, antes = "") => `<!doctype html><html><head><base target="_blank"><style>
      html,body{margin:0;padding:0;background:#fff;color:#242424;overflow-x:auto;overflow-y:hidden}
      body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;overflow-wrap:anywhere;padding:16px}
      img{max-width:100%;height:auto} table{max-width:100%}
      *{position:static!important}
    </style></head><body>${antes}${emailLimpo(html)}</body></html>`;
