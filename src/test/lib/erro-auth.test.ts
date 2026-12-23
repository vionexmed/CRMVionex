import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { erroDoLink, mensagemErroAuth } from "@/lib/erro-auth";

const semComentarios = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

describe("erros de acesso em português, com o que fazer", () => {
  it.each([
    ["Invalid login credentials", "E-mail ou senha incorretos"],
    ["Email not confirmed", "ainda não foi confirmado"],
    ["User already registered", "Já existe uma conta"],
    ["Password should be at least 6 characters.", "pelo menos 6 caracteres"],
    ["For security purposes, you can only request this after 42 seconds.", "Aguarde 42 segundos"],
    ["Email rate limit exceeded", "Muitas tentativas"],
    ["Failed to fetch", "Sem conexão"],
  ])("%s", (original, esperado) => {
    expect(mensagemErroAuth({ message: original })).toContain(esperado);
  });

  it("mensagem desconhecida passa adiante, sem virar [object Object]", () => {
    expect(mensagemErroAuth({ message: "Algo novo" })).toBe("Algo novo");
    expect(mensagemErroAuth({ message: "x" })).not.toContain("[object Object]");
  });
});

describe("as telas de acesso não mostram o erro cru", () => {
  /**
   * `error.message` do Auth chega em inglês ("Invalid login credentials") e era
   * mostrado direto, na primeira tela do produto.
   */
  it.each(["src/pages/Login.tsx", "src/pages/ResetPassword.tsx"])("%s traduz o erro", (arquivo) => {
    const src = semComentarios(readFileSync(arquivo, "utf8"));
    expect(src).toContain("mensagemErroAuth(");
    expect(src).not.toMatch(/description: error\.message/);
  });

  it.each(["src/pages/Login.tsx", "src/pages/ResetPassword.tsx", "src/pages/AcceptInvite.tsx"])(
    "%s usa a casca de acesso",
    (arquivo) => {
      expect(semComentarios(readFileSync(arquivo, "utf8"))).toContain("<AuthShell>");
    },
  );

  it("a casca é sempre clara, sem cor cravada, e a cena é só desenho", () => {
    const src = semComentarios(readFileSync("src/components/auth/AuthShell.tsx", "utf8"));
    expect(src).toContain("vx-claro");
    // Não vira ruído no leitor de tela, e para quem pediu menos movimento fica parada.
    expect(src).toMatch(/aria-hidden="true" className="vx-cena/);
    const css = readFileSync("src/index.css", "utf8");
    expect(css.indexOf("animation: vxCenaSai")).toBeGreaterThan(css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .vx-palco"));
    expect(src).not.toMatch(/#[0-9a-fA-F]{6}/);
  });
});

describe("link de acesso vencido", () => {
  const VENCIDO = "error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired";
  it("explica em português, venha o motivo no hash ou na busca", () => {
    for (const endereco of [{ hash: `#${VENCIDO}`, search: "" }, { hash: "", search: `?${VENCIDO}` }]) {
      expect(erroDoLink(endereco)).toBe("O link expirou ou já foi usado. Peça um novo.");
    }
  });
  it("endereço sem erro não acusa nada", () => {
    expect(erroDoLink({ hash: "#access_token=x&type=recovery", search: "" })).toBeNull();
    expect(erroDoLink({ hash: "", search: "?code=abc" })).toBeNull();
  });
});
