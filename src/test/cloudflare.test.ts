import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LEITORES_DE_LINK } from "../../infra/cartao-do-link";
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

  it("o link do orçamento aparece no WhatsApp com o nome da empresa, sem confiar no texto dela", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => {
      expect(u).toBe("https://banco.exemplo/functions/v1/orcamento-publico?so=cartao&token=abc");
      return Response.json({ empresa: 'Sol "&" Mar', titulo: "</title><script>1</script>", numero: 7, logo: "https://x.y/logo.png" });
    }));
    ARQUIVOS["/"] = () => new Response(readFileSync("index.html", "utf8"));
    const html = await (await pedir("/o/abc", { headers: { "user-agent": "WhatsApp/2.23.20.0" } })).text();
    expect(html).toContain("<title>Orçamento de Sol &#34;&#38;&#34; Mar</title>");
    expect(html).toContain('<meta property="og:image" content="https://x.y/logo.png">');
    expect(html).not.toContain("<script>1</script>");
    expect(html.match(/og:title/g)).toHaveLength(1);
    expect(html.slice(html.indexOf("<head"), html.indexOf("</head>"))).not.toMatch(/IA BRAZIL|vercel\.app/);
    // Pessoa abre a página normal, sem pedir nada ao banco antes.
    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("não devia"); }));
    expect(await (await pedir("/o/abc", { headers: { "user-agent": "Mozilla/5.0 (iPhone) Safari" } })).text()).toContain("<title>IA BRAZIL</title>");
  });

  it("a Vercel atende os mesmos leitores de link e o mesmo banco", () => {
    const v = JSON.parse(readFileSync("vercel.json", "utf8")).rewrites;
    const doCartao = v.find((r: { source: string }) => r.source === "/o/:token");
    expect(doCartao.has[0].value).toBe(`.*(${LEITORES_DE_LINK.source}).*`);
    const banco = v[0].destination.split("/:funcao")[0];
    expect(readFileSync("api/cartao.ts", "utf8")).toContain(`"${banco}"`);
  });
});
