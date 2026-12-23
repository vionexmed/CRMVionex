import { cartaoDoLink } from "../infra/cartao-do-link";

/** Só na Vercel: responde aos leitores de link (`/o/*` em vercel.json). Na Cloudflare é o `servidor.ts`. */
export const config = { runtime: "edge" };

const FUNCOES = "https://kschuwekbrrwmhzinsrv.supabase.co/functions/v1";

export default async function cartao(pedido: Request): Promise<Response> {
  const url = new URL(pedido.url);
  const html = await fetch(new URL("/index.html", url)).then((r) => r.text());
  return new Response(await cartaoDoLink(html, FUNCOES, url.searchParams.get("token") ?? ""), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
