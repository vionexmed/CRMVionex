import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { atenderOrcamento } from "../../../supabase/functions/_shared/orcamento/atender";
import { empresaDaPessoa, motivoDaTrava, SUSPENSA } from "../../../supabase/functions/_shared/acesso";
import { bancoDeMentira } from "../orcamentos/banco-de-mentira";

const PASTA = "supabase/functions";
const ler = (f: string) => readFileSync(`${PASTA}/${f}`, "utf8");
const funcoes = readdirSync(PASTA).filter((f) => f !== "_shared" && !f.includes("."));

describe("as funções usam a chave do servidor, e por isso perguntam antes", () => {
  it("nenhuma descobre a empresa da pessoa lendo o perfil: quem responde é o banco, que sabe da trava", () => {
    const arquivos = [...funcoes.map((f) => `${f}/index.ts`), ...readdirSync(`${PASTA}/_shared`, { recursive: true }).map(String).filter((f) => f.endsWith(".ts")).map((f) => `_shared/${f}`)];
    const diretas = arquivos.filter((f) => /from\(["']profiles["']\)\s*\.select\(["']org_id["']\)/.test(ler(f)));
    expect(diretas).toEqual([]);
  });

  /** Onde cada recurso sai da plataforma: envia, liga, conecta ou gasta. */
  it.each([
    ["whatsapp", ["whatsapp-send/index.ts", "whatsapp-waba-setup/index.ts", "whatsapp-pair/index.ts", "whatsapp-numbers/index.ts"]],
    ["instagram", ["instagram-send/index.ts", "instagram-oauth-start/index.ts"]],
    ["email", ["gmail-send/index.ts", "gmail-sync/index.ts", "gmail-oauth-start/index.ts", "_shared/gmail-sender.ts"]],
    ["ligacao", ["ligacao/index.ts", "telefonia-conectar/index.ts", "ligacao-webhook/index.ts"]],
    ["orcamento", ["_shared/orcamento/atender.ts"]],
    ["api", ["_shared/chave-de-api.ts", "_shared/fire-webhooks.ts"]],
    ["ia", ["atendente/index.ts"]],
  ])("%s", (recurso, arquivos) => {
    for (const f of arquivos) expect(ler(f), f).toMatch(new RegExp(`(travaDaEmpresa|motivoDaTrava|quemChama|entrar)\\([^;]*"${recurso}"`));
  });

  it("a frase diz o que está desligado, e a empresa bloqueada fala mais alto", async () => {
    const banco = bancoDeMentira({ empresa_acesso: [{ org_id: "b", bloqueada: true, desligados: [] }, { org_id: "c", bloqueada: false, desligados: ["whatsapp"] }], profiles: [{ id: "pb", org_id: "b" }, { id: "pc", org_id: "c" }] });
    expect(await motivoDaTrava(banco, "b", "whatsapp")).toBe(SUSPENSA);
    expect(await motivoDaTrava(banco, "c", "whatsapp")).toBe("O WhatsApp está desligado para a sua empresa. Fale com o suporte.");
    expect(await motivoDaTrava(banco, "c", "email")).toBeNull();
    expect((await empresaDaPessoa(banco, "pb")).data).toBeNull();
    expect((await empresaDaPessoa(banco, "pc")).data).toEqual({ org_id: "c" });
  });

  it("banco ainda sem a função não para o CRM de ninguém", async () => {
    const calar = vi.spyOn(console, "error").mockImplementation(() => {});
    const banco = { rpc: async () => ({ data: null as null, error: { message: "não existe" } }) };
    expect(await motivoDaTrava(banco, "a", "whatsapp")).toBeNull();
    calar.mockRestore();
  });

  it.each([["a empresa bloqueada", { bloqueada: true, desligados: [] as string[] }], ["o recurso desligado", { bloqueada: false, desligados: ["orcamento"] }]])("com %s, o link do orçamento não abre", async (_caso, acesso) => {
    const token = "ab12".repeat(16);
    const banco = bancoDeMentira({ orcamentos: [{ id: "o", org_id: "a", token, status: "enviado", numero: 1 }], empresa_acesso: [{ org_id: "a", ...acesso }] });
    const r = await atenderOrcamento(new Request(`http://localhost/orcamento-publico?token=${token}`), banco as never);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.corpo)).toContain("fora do ar");
  });
});

it("quem vai mandar na plataforma só entra com o e-mail confirmado, e nunca trava o cadastro dos outros", () => {
  const sql = readFileSync("supabase/migrations/20261228100000_dono_previsto.sql", "utf8");
  expect(sql).toContain("IF NEW.email_confirmed_at IS NULL THEN RETURN NULL");
  expect(sql).toContain("EXCEPTION WHEN OTHERS");
  expect(sql).toContain("REVOKE ALL ON public.plataforma_dono_previsto FROM anon, authenticated");
  // O repositório é público: o e-mail do dono só vai no SQL que ele roda.
  expect(sql).not.toMatch(/@[a-z]+\.(com|br)/);
});
