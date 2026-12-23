/*
 * Gera os ícones e a imagem que aparece quando o link é colado no WhatsApp. Rode da raiz do projeto:
 *   node scripts/previa-do-link.mjs
 * A prévia fica guardada POR ENDEREÇO nesses aplicativos: imagem nova pede nome novo aqui e no index.html.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { chromium } = createRequire(process.env.PLAYWRIGHT ?? import.meta.url)("playwright");
const NOME = readFileSync("supabase/functions/_shared/plataforma.ts", "utf8").match(/PLATAFORMA = "([^"]+)"/)[1];
const FONTE = "font-family:'Segoe UI',Selawik,Inter,system-ui,sans-serif;font-weight:600;color:#fff;margin:0;display:flex";
const icone = (canto) => `<body style="${FONTE};width:100vw;height:100vh;align-items:center;justify-content:center;background:#0F6CBD;border-radius:${canto};font-size:56vw;letter-spacing:-.05em">${NOME.slice(0, 2)}</body>`;
const previa = `<body style="${FONTE};box-sizing:border-box;width:1200px;height:630px;flex-direction:column;justify-content:space-between;padding:80px;background:radial-gradient(90% 90% at 90% 0,#0F548C,transparent 70%),#082338">
  <div style="font-size:44px">${NOME}</div><div style="font-size:82px;line-height:1.08;letter-spacing:-.03em;max-width:900px">Da primeira mensagem ao negócio fechado.</div></body>`;
const navegador = await chromium.launch();
for (const [arquivo, html, w, h] of [["favicon.png", icone("22%"), 64, 64], ["apple-touch-icon.png", icone("0"), 180, 180], ["previa-1.png", previa, 1200, 630]]) {
  const p = await navegador.newPage({ viewport: { width: w, height: h } });
  await p.setContent(html);
  await p.screenshot({ path: `public/${arquivo}`, omitBackground: true });
}
await navegador.close();
