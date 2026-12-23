// @vitest-environment jsdom
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter, Navigate, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const org = "6f9619ff-8b86-4011-b42d-00c04fc964ff";
const banco = vi.hoisted(() => ({ falou: [] as string[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: new Proxy({}, { get: (_, parte: string) => {
    if (parte === "auth") return { getSession: async () => ({ data: { session: null as null } }) };
    const consulta: unknown = new Proxy(() => {}, { get: (_f, p) => (p === "then" ? undefined : () => consulta), apply: () => consulta });
    return (...a: unknown[]) => { banco.falou.push(`${parte}(${String(a[0])})`); return consulta; };
  } }),
}));
const pessoa = { user: { id: "eu", email: "pessoa@empresa.com" }, profile: { id: "eu", org_id: "6f9619ff-8b86-4011-b42d-00c04fc964ff", name: "Pessoa Teste", email: "pessoa@empresa.com" }, role: "owner", isAdmin: true, loading: false, session: {} as object, refreshProfile: async () => {}, signOut: async () => {} };
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => pessoa }));

import { ProvedorDoAgente } from "@/components/agente/ProvedorDoAgente";
import { Ensaio } from "@/components/esqueletos/Ensaio";
import * as amostra from "@/components/esqueletos/amostra";
import { anotarQuantidades, naQuantidade, quantidadesGuardadas } from "@/components/esqueletos/quantidades";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QUANTIDADES } from "@/lib/foto-da-tela";

/** Toda página da casca, com cada aba que muda o desenho dela. */
const TELAS: [rota: string, pagina: () => Promise<{ default: ComponentType }>, abas?: string[]][] = [
  ["/dashboard", () => import("@/pages/Dashboard")],
  ["/contacts", () => import("@/pages/Contacts")],
  ["/companies", () => import("@/pages/Companies")],
  ["/activities", () => import("@/pages/Activities"), ["", "ver=calendario"]],
  ["/deals", () => import("@/pages/Deals"), ["", "visao=list", "visao=forecast"]],
  ["/deals/:id", () => import("@/pages/DealDetail")],
  ["/orcamentos", () => import("@/pages/Orcamentos")],
  ["/produtos", () => import("@/pages/Produtos")],
  ["/agente", () => import("@/pages/Agente")],
  ["/atendimento", () => import("@/pages/Atendimento"), ["", "thread=whatsapp:amostra-contato-0"]],
  ["/atendimento/fluxo", () => import("@/pages/FluxoAutomatico")],
  ["/atendimento/fluxo/instagram", () => import("@/pages/FluxosDoInstagram")],
  ["/atendimento/fluxo/instagram/:id", () => import("@/pages/FluxoDoInstagram")],
  ["/inbox", () => import("@/pages/Inbox")],
  ["/reports", () => import("@/pages/Reports"), ["", "aba=sales", "aba=atendimento", "aba=activities", "aba=contacts", "aba=marketing", "aba=custom"]],
  ["/plataforma", () => import("@/pages/Plataforma")],
  ["/team", () => import("@/pages/Team")],
  ["/settings", () => import("@/pages/Settings"), ["aba=profile", "aba=appearance", "aba=general", "aba=pipelines", "aba=automacoes", "aba=agente", "aba=custom-fields", "aba=email-signature"]],
  ["/settings/integrations", () => import("@/pages/Integrations"), ["", "aba=lead-capture", "aba=tracking", "aba=api", "aba=import-export"]],
  ["/settings/email", () => import("@/pages/MyEmail")],
  ["/settings/security", () => import("@/pages/SecuritySettings"), ["", "aba=audit"]],
];

const LUGAR = { topo: 0, esquerda: 0, largura: 1200, altura: 800 };
async function ensaiar(rota: string, Pagina: ComponentType, busca = "") {
  const aoFotografar = vi.fn();
  const consultas = new QueryClient();
  // A casca, fora do ensaio, já sabe se a empresa tem a IA.
  consultas.setQueryData(["ia-ligada", org], true);
  const tela = render(
    <QueryClientProvider client={consultas}>
      <MemoryRouter initialEntries={[`${rota.replace(":id", org)}?${busca}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <TooltipProvider><SidebarProvider><ProvedorDoAgente><div data-casca><Routes>
          <Route path={rota} element={<Ensaio lugar={LUGAR} aoFotografar={aoFotografar}><Pagina /></Ensaio>} />
          <Route path="*" element={<p>saiu da rota</p>} />
        </Routes></div></ProvedorDoAgente></SidebarProvider></TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await act(async () => { await Promise.resolve(); });
  return { aoFotografar, consultas, tela };
}

const estiloDe = window.getComputedStyle.bind(window);
beforeEach(() => {
  localStorage.clear();
  banco.falou.length = 0;
  // O jsdom não tem pseudo-elementos, e reclama a cada um.
  window.getComputedStyle = (el) => estiloDe(el);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("toda tela se monta no ensaio", () => {
  it.each(TELAS)("%s", async (rota, pagina, abas = [""]) => {
    const { default: Pagina } = await pagina();
    for (const aba of abas) {
      const pedidas: string[] = [];
      const original = amostra.amostraDe;
      vi.spyOn(amostra, "amostraDe").mockImplementation((chave, fora) => {
        const dados = original(chave, fora);
        if (dados === undefined) pedidas.push(JSON.stringify(chave));
        return dados;
      });
      const { aoFotografar, consultas, tela } = await ensaiar(rota, Pagina, aba);
      expect(aoFotografar.mock.calls.length, `${rota}?${aba} não tirou foto`).toBe(1);
      expect(aoFotografar.mock.calls[0][0], `${rota}?${aba} quebrou com a amostra`).not.toBeNull();
      // Consulta sem amostra deixa a página carregando para sempre dentro do ensaio.
      expect(pedidas, `${rota}?${aba}: falta em amostra.ts`).toEqual([]);
      expect(tela.container.querySelectorAll(".vx-ensaio .vx-esqueleto").length, `${rota}?${aba} ficou carregando`).toBe(0);
      expect(tela.container.textContent).not.toContain("saiu da rota");
      expect(banco.falou, `${rota}?${aba} falou com o banco`).toEqual([]);
      expect(consultas.getQueryCache().getAll().filter((q) => q.state.fetchStatus !== "idle")).toHaveLength(0);
      cleanup();
      vi.restoreAllMocks();
    }
  }, 30_000);
});

describe("o ensaio", () => {
  it("não navega nem derruba a tela: sem foto, avisa e pronto", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { tela } = await ensaiar("/contacts", () => <Navigate to="/dashboard" />);
    expect(tela.container.textContent).not.toContain("saiu da rota");
    cleanup();
    const { aoFotografar } = await ensaiar("/contacts", () => { throw new Error("quebrou"); });
    expect(aoFotografar).toHaveBeenCalledWith(null);
  });
});

describe("a quantidade de cada lista", () => {
  it("guarda só o número, nunca o conteúdo nem o id de ninguém", () => {
    const consultas = new QueryClient();
    const chave = ["companies", org];
    const tela = render(<QueryClientProvider client={consultas}><i /></QueryClientProvider>);
    consultas.setQueryData(chave, [{ id: "1", name: "Ana Souza" }, { id: "2", name: "Carlos" }]);
    vi.spyOn(consultas.getQueryCache().getAll()[0], "getObserversCount").mockReturnValue(1);
    anotarQuantidades(consultas);
    tela.unmount();
    const guardado = localStorage.getItem(QUANTIDADES) ?? "";
    expect(guardado).toBe('{"companies|#":2}');
    expect(naQuantidade(chave, [1, 2, 3, 4], quantidadesGuardadas())).toEqual([1, 2]);
  });

  it("consulta que veio vazia continua vazia, e a nunca vista usa a amostra", () => {
    const guardadas = { "tags|#": 0, "email-connections|#|minha": null as null, "integracoes|#|whatsapp": { conta: null as null, pessoais: 0 } };
    expect(naQuantidade(["tags", org], [1, 2], guardadas)).toEqual([]);
    expect(naQuantidade(["email-connections", org, "minha"], { id: 1 }, guardadas)).toBeNull();
    expect(naQuantidade(["integracoes", org, "whatsapp"], { conta: { a: 1 }, numero: { b: 2 }, pessoais: [1] }, guardadas)).toEqual({ conta: null, numero: { b: 2 }, pessoais: [] });
    expect(naQuantidade(["deals", org], [1, 2], guardadas)).toEqual([1, 2]);
  });
});
