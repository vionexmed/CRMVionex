// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { EmpresaNoTopo, VestirDaEmpresa } from "@/components/layout/Marca";
import { hslDeRgb, rampaDaCor } from "@/lib/cores-de-destaque";
import { guardarMarca, lerLogo, limparMarca, marcaDeSettings, marcaGuardada, SEM_MARCA } from "@/lib/marca-da-empresa";

const vivo = vi.hoisted(() => ({ usuario: "ana", org: undefined as undefined | { nome: string; settings: object } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: vivo.usuario } }) }));
vi.mock("@/hooks/queries/useOrganizacao", () => ({ useOrganizacao: () => ({ data: vivo.org }) }));

const LARANJA = { logo: "https://x/a.png", cor: "#ff6600", larga: false, clara: false, cores: ["#ff6600"] };
const cor = () => document.documentElement.style.getPropertyValue("--marca-80");
const tela = () => render(<ThemeProvider><VestirDaEmpresa /><EmpresaNoTopo /></ThemeProvider>);
beforeEach(() => { localStorage.clear(); vivo.usuario = "ana"; vivo.org = undefined; document.head.innerHTML = '<link rel="icon" href="/favicon.png">'; });
afterEach(() => { cleanup(); document.documentElement.removeAttribute("style"); });

/** Uma imagem de `w`×`h` em que cada ponto é `[r,g,b,a]`. */
const imagem = (w: number, h: number, ponto: (x: number, y: number) => number[]) => Array.from({ length: w * h }, (_, i) => ponto(i % w, Math.floor(i / w))).flat();

describe("a logo", () => {
  it("é recortada, e a cor dela vence o preto e o branco", () => {
    const px = imagem(20, 10, (x, y) => (x < 2 || y < 3 ? [0, 0, 0, 0] : x < 6 ? [255, 102, 0, 255] : [10, 10, 10, 255]));
    expect(lerLogo(px, 20, 10)).toEqual({ caixa: { x: 2, y: 3, largura: 18, altura: 7 }, cores: ["#ff6600"], larga: true, clara: false });
  });
  it("branca sobre transparente pede fundo escuro; preta não inventa cor viva", () => {
    expect(lerLogo(imagem(8, 8, (x) => (x < 4 ? [255, 255, 255, 255] : [0, 0, 0, 0])), 8, 8)).toMatchObject({ clara: true });
    expect(lerLogo(imagem(8, 8, () => [5, 5, 5, 255]), 8, 8)!.cores).toEqual(["#404040"]);
    expect(lerLogo(imagem(4, 4, () => [0, 0, 0, 0]), 4, 4)).toBeNull();
  });
  it("a rampa guarda o matiz da empresa", () => {
    const matiz = (hsl: string) => parseFloat(hsl);
    expect(matiz(rampaDaCor("#ff0033")[80])).toBeCloseTo(hslDeRgb(255, 0, 51)[0], 0);
  });
});

describe("a marca é da empresa, e só dela", () => {
  it("json estranho não vira marca", () => {
    expect(marcaDeSettings({ marca: { logo: "javascript:alert(1)", cor: "red;}", cores: ["x", "#112233"], larga: "sim" } })).toEqual({ ...SEM_MARCA, cores: ["#112233"] });
    for (const x of [null, 3, "a", {}, { marca: [] }, { marca: null }]) expect(marcaDeSettings(x)).toEqual(SEM_MARCA);
  });
  it("veste ao entrar e devolve tudo ao sair", () => {
    const antes = document.querySelector<HTMLLinkElement>("link")!.href;
    vivo.org = { nome: "Padaria", settings: { marca: LARANJA } };
    const { unmount } = tela();
    expect(cor()).toBe(rampaDaCor("#ff6600")[80]);
    expect(document.querySelector<HTMLLinkElement>("link")!.href).toBe(LARANJA.logo);
    unmount();
    expect(document.querySelector<HTMLLinkElement>("link")!.href).toBe(antes);
  });
  it("abre com a da última vez, e outra conta no mesmo aparelho não a vê", () => {
    guardarMarca("ana", { nome: "Padaria", marca: LARANJA });
    tela(); expect(cor()).toBe(rampaDaCor("#ff6600")[80]); expect(screen.getByText("Padaria")).toBeTruthy();
    cleanup(); document.documentElement.removeAttribute("style"); vivo.usuario = "beto";
    tela(); expect(cor()).toBe(""); expect(screen.queryByText("Padaria")).toBeNull();
    limparMarca(); expect(marcaGuardada("ana")).toEqual({ nome: "", marca: SEM_MARCA });
  });
});
