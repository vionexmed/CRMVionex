/**
 * Funções chamadas por quem não tem sessão no CRM precisam de `verify_jwt = false`.
 *
 * Sem isso a plataforma devolve 401 antes de o código rodar, e a tela continua
 * ensinando a usar algo que nunca responde. Foi o caso da API e do rastreamento.
 * As demais seguem exigindo login: a lista é fechada nos dois sentidos.
 */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";

const SEM_LOGIN = [
  "email-track", "gmail-oauth-callback", "instagram-oauth-callback", "instagram-webhook",
  "lead-capture", "ligacao-webhook", "orcamento-publico", "public-api", "tracking", "whatsapp-webhook",
];

describe("funções sem login", () => {
  const config = readFileSync("supabase/config.toml", "utf8");
  const abertas = Array.from(
    config.matchAll(/^\[functions\.([a-z-]+)\]\s*\nverify_jwt = false$/gm), (m) => m[1],
  ).sort();

  it("são exatamente as que terceiros chamam", () => expect(abertas).toEqual(SEM_LOGIN));

  it("existem no projeto", () => {
    for (const nome of abertas) expect(existsSync(`supabase/functions/${nome}/index.ts`), nome).toBe(true);
  });
});
