import { afterEach, describe, expect, it, vi } from "vitest";
import { aberturaDoAcesso, lembrarQuemEntrou, quemEntrou, TODAS_AS_FRASES } from "@/components/auth/abertura";
import { contasLigadas, lerContasDoAparelho } from "@/lib/api/contas-de-entrada";
import { readFileSync, statSync } from "node:fs";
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

  it("a casca é sempre clara, e o filme na lateral é só cenário", () => {
    const src = semComentarios(readFileSync("src/components/auth/AuthShell.tsx", "utf8"));
    expect(src).toContain("vx-claro");
    // Chega depois do formulário, e se falhar o acesso continua de pé.
    expect(src).toMatch(/lazyChunk\(\(\) => import\("@\/components\/auth\/FilmeDoAcesso"\)/);
    expect(src).toMatch(/<CaixaDoFilme><Suspense/);
    const filme = semComentarios(readFileSync("src/components/auth/FilmeDoAcesso.tsx", "utf8"));
    // Mudo, fora do leitor de tela, com pausa, e parado para quem pediu menos movimento.
    expect(filme).toMatch(/<video[^>]*muted[^>]*aria-hidden="true"/);
    expect(filme).toContain("Pausar o vídeo");
    expect(filme).toContain("prefers-reduced-motion: reduce");
    expect(src + filme).not.toMatch(/#[0-9a-fA-F]{6}/);
    // Pesa pouco o bastante para não atrapalhar quem está numa rede ruim.
    expect(statSync("src/assets/acesso.mp4").size).toBeLessThan(8e6);
    expect(statSync("src/assets/acesso.webp").size).toBeLessThan(2e5);
  });
});

describe("o cumprimento da entrada", () => {
  const em = (d: string, nome?: string | null) => aberturaDoAcesso(new Date(d), nome);
  it("acompanha a hora de quem abre, e só tem nome em aparelho onde a pessoa já entrou", () => {
    expect(em("2026-12-23T08:00").titulo).toBe("Bom dia");
    expect(em("2026-12-23T12:00", "Lia").titulo).toBe("Boa tarde, Lia");
    expect(em("2026-12-23T18:00").titulo).toBe("Boa noite");
    expect(em("2026-12-23T02:00").titulo).toBe("Boa noite");
  });

  it("a frase muda a cada dia e a cada turno, e a madrugada ainda é a noite de ontem", () => {
    const terca = em("2026-12-22T09:00").frase, quarta = em("2026-12-23T09:00").frase;
    expect(terca).not.toBe(quarta);
    expect(em("2026-12-23T14:00").frase).not.toBe(quarta);
    expect(em("2026-12-24T01:00").frase).toBe(em("2026-12-23T22:00").frase);
  });

  it("datas especiais têm a frase delas", () => {
    expect(em("2026-12-31T10:00").frase).toContain("Último dia do mês");
    expect(em("2027-02-28T10:00").frase).toContain("Último dia do mês");
    expect(em("2027-01-01T10:00").frase).toContain("Mês novo");
    expect(em("2026-12-19T10:00").frase).toContain("Fim de semana");
    expect(em("2026-12-21T09:00").frase).toContain("Boa semana");
    expect(em("2026-12-18T15:00").frase).toContain("Sextou");
  });

  it("cabe em duas linhas e serve a qualquer ramo", () => {
    for (const f of TODAS_AS_FRASES) { expect(f.length, f).toBeLessThan(60); expect(f).not.toMatch(/clínic|médic|paciente|loja|imóve/i); }
  });

  it("guarda só o primeiro nome, nunca o e-mail", () => {
    const guardado = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => guardado.set(k, v), removeItem: (k: string) => guardado.delete(k) });
    lembrarQuemEntrou("Lia Campos"); expect(quemEntrou()).toBe("Lia");
    lembrarQuemEntrou("lia@exemplo.com"); expect(quemEntrou()).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("entrar com Google ou Microsoft", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const responde = (corpo: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, json: async () => corpo })));

  it("só existe o botão do que está ligado no Supabase", async () => {
    responde({ external: { email: true, azure: true, google: true, facebook: true } });
    expect(await contasLigadas()).toEqual(["google", "azure"]);
    responde({ external: { google: true, azure: false } });
    expect(await contasLigadas()).toEqual(["google"]);
  });

  it("sem resposta do servidor, nenhum botão nasce e a tela não quebra", async () => {
    responde({}, false);
    expect(await contasLigadas()).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    expect(await contasLigadas()).toBeNull();
    expect(lerContasDoAparelho()).toEqual([]);
  });

  it("desistir na tela do Google volta com o motivo em português", () => {
    expect(erroDoLink({ hash: "", search: "?error=access_denied&error_code=access_denied" })).toContain("foi cancelada");
    expect(mensagemErroAuth({ message: "Unsupported provider: provider is not enabled" })).toContain("não está disponível");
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
