// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ signUp: vi.fn(), resend: vi.fn(async () => ({ error: null as null })), signInWithOtp: vi.fn(async () => ({ error: null as null })), usuario: null as { id: string } | null }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: auth.usuario, loading: false }) }));
vi.mock("@/components/auth/FilmeDoAcesso", () => ({ FilmeDoAcesso: (): null => null }));
vi.mock("@/lib/api/contas-de-entrada", () => ({ lerContasDoAparelho: () => ["google"], contasLigadas: async () => ["google"] }));

import { dentroDeAplicativo } from "@/lib/navegador";
import { guardarOrigem, linkDoAnuncio, nomeDaOrigem, origemGuardada } from "@/lib/origem";
import { lerCadastroDoGoogle, lerPixel, lerTagDoGoogle } from "@/lib/api/plataforma";
import Login from "@/pages/Login";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const NO_INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0";
const NUMEROS = { meta: "123456789012345", google: "AW-1234567890", cadastro: "AW-1234567890/AbCdEfGh" };
const codigos = () => [...document.querySelectorAll<HTMLScriptElement>("head script[src]")].map((s) => new URL(s.src).hostname);

let medicao: object = {};
beforeEach(() => {
  localStorage.clear(); document.head.innerHTML = ""; medicao = {}; auth.usuario = null;
  auth.signUp.mockReset().mockResolvedValue({ data: { user: { id: "nova", identities: [{}] }, session: null }, error: null }); auth.resend.mockClear(); auth.signInWithOtp.mockClear();
  delete window.fbq; delete window.gtag; window.dataLayer = undefined;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(medicao))));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("de onde a pessoa veio", () => {
  it("guarda a campanha uma vez, com a primeira página, e o anúncio novo vale no lugar do velho", () => {
    guardarOrigem("https://crm.com/conheca?utm_source=meta&utm_medium=cpc&utm_campaign=Janeiro&x=1", "https://l.instagram.com/");
    guardarOrigem("https://crm.com/criar-conta?utm_source=meta&utm_medium=cpc&utm_campaign=Janeiro", "https://crm.com/conheca");
    expect(origemGuardada()).toEqual({ utm_source: "meta", utm_medium: "cpc", utm_campaign: "Janeiro", site: "l.instagram.com", pagina: "/conheca" });
    guardarOrigem("https://crm.com/", "https://outro.com/");
    expect(origemGuardada()?.utm_campaign).toBe("Janeiro");
    guardarOrigem("https://crm.com/conheca?gclid=abc", "");
    expect(origemGuardada()).toEqual({ gclid: "abc", pagina: "/conheca" });
  });
  it("vence em 90 dias, e lixo no aparelho não quebra a página", () => {
    localStorage.setItem("vx-origem", JSON.stringify({ utm_source: "meta", em: Date.now() - 91 * 86_400_000 }));
    expect(origemGuardada()).toBeUndefined();
    localStorage.setItem("vx-origem", "{quebrado");
    expect(origemGuardada()).toBeUndefined();
  });
  it.each([
    [{ utm_source: "meta", utm_medium: "cpc" }, "Meta Ads"], [{ utm_source: "ig", utm_medium: "paid" }, "Meta Ads"],
    [{ gclid: "x" }, "Google Ads"], [{ utm_source: "google", utm_medium: "cpc" }, "Google Ads"], [{ utm_source: "google", utm_medium: "organic" }, "google"],
    [{ fbclid: "x" }, "Facebook ou Instagram"], [{ site: "l.instagram.com" }, "Facebook ou Instagram"], [{ site: "www.google.com.br" }, "Busca do Google"],
    [{ site: "www.parceiro.com" }, "parceiro.com"], [undefined, ""],
  ])("%j aparece como “%s”", (origem, nome) => expect(nomeDaOrigem(origem)).toBe(nome));
  it("o link pronto volta reconhecido", () => {
    for (const [onde, nome] of [["meta", "Meta Ads"], ["google", "Google Ads"]] as const) {
      localStorage.clear();
      guardarOrigem(linkDoAnuncio("https://crm.com", onde), "");
      expect(nomeDaOrigem(origemGuardada())).toBe(nome);
    }
  });
});

describe("os números colados na página Plataforma", () => {
  it("servem soltos ou dentro do código que a Meta e o Google mandam copiar", () => {
    expect(lerPixel("fbq('init', '998877665544332');")).toBe("998877665544332");
    expect(lerPixel(" 998877665544332 ")).toBe("998877665544332");
    expect(lerTagDoGoogle("gtag('config', 'aw-1234567890');")).toBe("AW-1234567890");
    expect(lerCadastroDoGoogle("gtag('event', 'conversion', {'send_to': 'AW-1234567890/AbC-D_ef'});")).toBe("AW-1234567890/AbC-D_ef");
    expect([lerPixel("abc"), lerTagDoGoogle("xx"), lerCadastroDoGoogle("AW-1234567890")]).toEqual(["", "", ""]);
  });
});

describe("a medição dos anúncios", () => {
  const carregar = async () => { vi.resetModules(); return import("@/lib/medicao"); };
  it("sem número cadastrado, não pergunta nem baixa nada", async () => {
    const m = await carregar();
    expect(await m.prepararMedicao()).toBe("nada");
    expect(codigos()).toEqual([]);
  });
  it("só entra depois do sim; o não vale para sempre", async () => {
    medicao = NUMEROS;
    const m = await carregar();
    expect(await m.prepararMedicao()).toBe("perguntar");
    m.escolherMedicao("nao");
    expect(await m.prepararMedicao()).toBe("nada");
    expect(codigos()).toEqual([]);
    m.escolherMedicao("sim");
    expect(await m.prepararMedicao()).toBe("ligada");
    expect(codigos()).toEqual(["connect.facebook.net", "www.googletagmanager.com"]);
    await m.prepararMedicao();
    expect(codigos()).toHaveLength(2);
  });
  it("o Pixel não lê sozinho os campos da página, e o cadastro conta nos dois", async () => {
    medicao = NUMEROS;
    const m = await carregar();
    m.escolherMedicao("sim");
    await m.contarCadastro();
    const meta = window.fbq!.queue as unknown[][];
    expect(meta[0]).toEqual(["set", "autoConfig", false, NUMEROS.meta]);
    expect(meta.at(-1)).toEqual(["track", "CompleteRegistration"]);
    expect((window.dataLayer as IArguments[]).map((a) => Array.from(a)).at(-1)).toEqual(["event", "conversion", { send_to: NUMEROS.cadastro }]);
  });
  it("servidor fora do ar não atrapalha o cadastro", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sem rede"); }));
    const m = await carregar();
    await expect(m.contarCadastro()).resolves.toBeUndefined();
  });
});

const montar = (rota: string) => render(<MemoryRouter initialEntries={[rota]}><Routes><Route path="/" element={<Login />} /><Route path="/criar-conta" element={<Login />} /><Route path="/dashboard" element={<p>dentro do CRM</p>} /></Routes></MemoryRouter>);
const preencher = () => {
  fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Paula Ramos" } });
  fireEvent.change(screen.getByLabelText("Empresa"), { target: { value: " Studio Aurora " } });
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "paula@empresa.com" } });
  fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo1" } });
  fireEvent.submit(screen.getByLabelText("Nome").closest("form")!);
};

describe("criar a conta", () => {
  it("o endereço do anúncio abre direto no cadastro, e a conta nasce sabendo a campanha", async () => {
    localStorage.setItem("vx-origem", JSON.stringify({ utm_source: "meta", utm_campaign: "Janeiro", em: Date.now() }));
    montar("/criar-conta");
    expect(screen.getByRole("heading", { name: "Criar conta" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Termos de uso" }).getAttribute("href")).toBe("/termos");
    preencher();
    await screen.findByText("Confirme seu e-mail");
    expect(auth.signUp.mock.calls[0][0].options.data).toMatchObject({ full_name: "Paula Ramos", empresa: "Studio Aurora", termos: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), origem: { utm_source: "meta", utm_campaign: "Janeiro" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar de novo" }));
    await waitFor(() => expect(auth.resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "paula@empresa.com" })));
  });
  it("avisa que o e-mail já tem conta, que o Supabase esconde como se tivesse criado", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "x", identities: [] }, session: null }, error: null });
    montar("/criar-conta");
    preencher();
    expect((await screen.findByRole("alert")).textContent).toContain("Já existe uma conta com este e-mail");
  });
  it("sem confirmação por e-mail, entra no CRM", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "x", identities: [{}] }, session: {} }, error: null });
    montar("/criar-conta");
    preencher();
    expect(await screen.findByText("dentro do CRM")).toBeTruthy();
  });
  it("o link por e-mail não cria conta para endereço digitado errado", async () => {
    montar("/");
    fireEvent.click(screen.getByRole("button", { name: /link/i }));
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "paulla@empresa.com" } });
    fireEvent.submit(screen.getByLabelText("E-mail").closest("form")!);
    await waitFor(() => expect(auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({ options: expect.objectContaining({ shouldCreateUser: false }) })));
  });
  it("dentro do Instagram o botão do Google some, porque o Google recusa entrar por ali", () => {
    expect([dentroDeAplicativo(SAFARI), dentroDeAplicativo(NO_INSTAGRAM)]).toEqual([false, true]);
    const ua = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(SAFARI);
    const { unmount } = montar("/criar-conta");
    expect(screen.queryByRole("button", { name: /Google/ })).not.toBeNull();
    unmount();
    ua.mockReturnValue(NO_INSTAGRAM);
    montar("/criar-conta");
    expect(screen.queryByRole("button", { name: /Google/ })).toBeNull();
    ua.mockRestore();
  });
});

describe("a página de apresentação", () => {
  const html = readFileSync("conheca.html", "utf8"), script = readFileSync("src/conheca/conheca.ts", "utf8");
  it("não puxa o CRM: só o script pequeno e as imagens que existem", () => {
    expect([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1])).toEqual(["/src/conheca/conheca.ts"]);
    expect([...script.matchAll(/from "([^"]+)"/g)].map((m) => m[1])).toEqual(["@/lib/medicao", "@/lib/origem"]);
    for (const f of ["src/lib/medicao.ts", "src/lib/origem.ts"]) expect(readFileSync(f, "utf8")).not.toMatch(/^import /m);
    for (const [, src] of html.matchAll(/(?:src|srcset)="(\/src\/[^"]+)"/g)) expect(existsSync(`.${src}`), src).toBe(true);
  });
  it("o endereço existe na Vercel antes da regra geral", () => {
    const rotas = (JSON.parse(readFileSync("vercel.json", "utf8")) as { rewrites: { source: string; destination: string }[] }).rewrites;
    expect(rotas.findIndex((r) => r.source === "/conheca")).toBeLessThan(rotas.findIndex((r) => r.destination === "/index.html"));
    expect(rotas.find((r) => r.source === "/conheca")?.destination).toBe("/conheca.html");
  });
  it("não promete preço, prazo grátis nem número que não temos", () => {
    expect(html).not.toMatch(/gr[áa]tis|R\$|\d+%|clientes satisfeitos|\bn[ºo°] ?1\b/i);
  });
});

it("os códigos de anúncio só são ligados antes do login", () => {
  for (const f of ["src/App.tsx", "src/components/layout/AppLayout.tsx", "src/pages/Index.tsx", "src/main.tsx"].filter(existsSync)) expect(readFileSync(f, "utf8"), f).not.toContain("lib/medicao");
});
