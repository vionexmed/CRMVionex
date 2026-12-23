import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import servidor from "../../infra/cloudflare/servidor";

/** O que a Cloudflare faz na frente do CRM. Cada caso aqui quebrou no simulador dela antes de ser tratado. */
const VIDEO = new Uint8Array(1000).map((_, i) => i % 251);
const ARQUIVOS: Record<string, () => Response> = {
  "/": () => new Response("<html>", { headers: { "content-type": "text/html" } }),
  "/assets/a.js": () => new Response("js", { headers: { "content-type": "text/javascript" } }),
  "/assets/filme.mp4": () => new Response(VIDEO, { headers: { "content-type": "video/mp4" } }),
};
const env = { FUNCOES: "https://banco.exemplo/functions/v1", ASSETS: { fetch: async (p: Request) => ARQUIVOS[new URL(p.url).pathname]?.() ?? new Response(null, { status: 404 }) } };
const pedir = (caminho: string, o?: RequestInit) => servidor.fetch(new Request(`https://crm.exemplo${caminho}`, o), env);
afterEach(() => { vi.unstubAllGlobals(); });

describe("o CRM na Cloudflare", () => {
  it("endereço de tela abre a página; arquivo de versão antiga dá 404", async () => {
    expect(await (await pedir("/deals/123")).text()).toBe("<html>");
    expect(await (await pedir("/assets/a.js")).text()).toBe("js");
    expect((await pedir("/assets/antigo.js")).status).toBe(404);
  });

  it("entrega o vídeo em pedaços, que é como o Safari toca", async () => {
    const r = await pedir("/assets/filme.mp4", { headers: { range: "bytes=10-19" } });
    expect([r.status, r.headers.get("content-range"), r.headers.get("content-length")]).toEqual([206, "bytes 10-19/1000", "10"]);
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([...VIDEO.slice(10, 20)]);
    const fim = await pedir("/assets/filme.mp4", { headers: { range: "bytes=-5" } });
    expect(fim.headers.get("content-range")).toBe("bytes 995-999/1000");
    expect((await pedir("/assets/filme.mp4", { headers: { range: "bytes=5000-" } })).status).toBe(416);
    expect((await pedir("/assets/filme.mp4")).status).toBe(200);
  });

  it("repassa à função o corpo e a assinatura intactos", async () => {
    const funcao = vi.fn(async (_: Request) => new Response("ok"));
    vi.stubGlobal("fetch", funcao);
    await pedir("/api/whatsapp-webhook/x?a=%20b", { method: "POST", body: '{"a": 1}', headers: { "x-hub-signature-256": "sha256=abc" } });
    const foi = funcao.mock.calls[0][0];
    expect(foi.url).toBe("https://banco.exemplo/functions/v1/whatsapp-webhook/x?a=%20b");
    expect([foi.method, await foi.text(), foi.headers.get("x-hub-signature-256")]).toEqual(["POST", '{"a": 1}', "sha256=abc"]);
  });

  it("só repassa as funções públicas, as mesmas que as telas oferecem", async () => {
    const funcao = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", funcao);
    const lista = readFileSync("src/lib/endereco-publico.ts", "utf8").match(/FuncaoPublica = ([^;]+);/)![1].match(/[\w-]+(?=")/g)!;
    for (const f of lista) expect((await pedir(`/api/${f}`)).status, f).toBe(200);
    expect(funcao).toHaveBeenCalledTimes(lista.length);
    for (const f of ["invite-member", "whatsapp-send", "lead-capture-x", ""]) expect((await pedir(`/api/${f}`)).status, f).toBe(404);
    expect(funcao).toHaveBeenCalledTimes(lista.length);
  });
});
