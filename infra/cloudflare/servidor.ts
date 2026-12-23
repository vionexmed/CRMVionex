import { cartaoDoLink, LEITORES_DE_LINK } from "../cartao-do-link";

export type Ambiente = { ASSETS: { fetch: (pedido: Request) => Promise<Response> }; FUNCOES: string };

/** As funções que o mundo de fora chama pelo domínio do CRM. A mesma lista de `src/lib/endereco-publico.ts`. */
const PUBLICAS = /^\/api\/(lead-capture|public-api|tracking|whatsapp-webhook|instagram-webhook)(\/.*)?$/;

/** O Safari só toca vídeo de quem entrega em pedaços, e a Cloudflare entrega o arquivo inteiro. */
async function emPedacos(pedido: Request, r: Response): Promise<Response> {
  const cabecalhos = new Headers(r.headers);
  cabecalhos.set("Accept-Ranges", "bytes");
  const m = pedido.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (r.status !== 200 || pedido.method !== "GET" || !m || (!m[1] && !m[2])) return new Response(r.body, { status: r.status, headers: cabecalhos });
  const tudo = await r.arrayBuffer(), total = tudo.byteLength;
  const de = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  const ate = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (de > ate) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  cabecalhos.set("Content-Range", `bytes ${de}-${ate}/${total}`);
  cabecalhos.set("Content-Length", String(ate - de + 1));
  return new Response(new Uint8Array(tudo, de, ate - de + 1), { status: 206, headers: cabecalhos });
}

export default {
  async fetch(pedido: Request, env: Ambiente): Promise<Response> {
    const url = new URL(pedido.url);
    if (url.pathname.startsWith("/api/")) {
      const m = url.pathname.match(PUBLICAS);
      if (!m) return Response.json({ error: "Endereço não encontrado." }, { status: 404 });
      // Corpo e cabeçalhos seguem intactos: a Meta assina o corpo, e a função confere a assinatura.
      return fetch(new Request(`${env.FUNCOES}/${m[1]}${m[2] ?? ""}${url.search}`, pedido), { redirect: "manual" });
    }
    if (url.pathname.startsWith("/assets/")) {
      const r = await env.ASSETS.fetch(pedido);
      // Arquivo de uma versão anterior: o 404 faz a aba aberta recarregar.
      if (r.status === 404) return new Response("Não encontrado", { status: 404 });
      return url.pathname.endsWith(".mp4") ? emPedacos(pedido, r) : r;
    }
    // Endereço de tela (`/deals/123`) não é arquivo: devolve a página, e o React abre a tela.
    const pagina = await env.ASSETS.fetch(new Request(new URL("/", url), { headers: pedido.headers }));
    const token = url.pathname.match(/^\/o\/([^/]+)$/)?.[1];
    if (!token || !LEITORES_DE_LINK.test(pedido.headers.get("user-agent") ?? "")) return pagina;
    return new Response(await cartaoDoLink(await pagina.text(), env.FUNCOES, decodeURIComponent(token)), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
  },
};
