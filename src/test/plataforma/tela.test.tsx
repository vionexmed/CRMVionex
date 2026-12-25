// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, acesso, refreshProfile, aviso } = vi.hoisted(() => ({ rpc: vi.fn(), acesso: { valor: {} as object | null, erro: null as { code: string } | null }, refreshProfile: vi.fn(async () => {}), aviso: { mudou: () => {} } }));
const hoje = new Date().toISOString();
const empresa = (id: string, nome: string, mais: object = {}) => ({
  id, nome, criada_em: "2026-01-10T12:00:00Z", dono_nome: "Marcos Lima", dono_email: `${id}@empresa.com`, pessoas: 3, ultimo_acesso: hoje, contatos: 1200, negocios: 4, mensagens: 30, conexoes: ["whatsapp"],
  bloqueada: false, recado: null as string | null, desligados: [] as string[], ia: true, limite_sugestoes: 1000, limite_agente: 300, usou_sugestoes: 2, usou_agente: 1, ...mais,
});
let empresas = [empresa("a", "Studio Aurora")];
const perfil = { ramo: "Comércio", equipe: "2 a 5", canais: ["WhatsApp", "Site"], anotados: "Planilha", dor: "Cliente esquecido", whatsapp: "+5511987654321" };
const cadastro = (org_id: string, mais: object = {}) => ({ org_id, marca: null as object | null, moeda: "BRL", perfil: null as object | null, documento: null as object | null, ...mais });
let cadastros: { data: ReturnType<typeof cadastro>[] | null; error: { code: string } | null } = { data: [], error: null };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (nome: string, p?: Record<string, unknown>) => {
      rpc(nome, p);
      const r = nome === "plataforma_cadastros" ? cadastros : nome === "meu_acesso" ? { data: acesso.valor, error: acesso.erro }
        : { data: nome === "plataforma_empresas" ? empresas : nome === "plataforma_banco" ? 1024 ** 2 * 80 : nome === "plataforma_empresa" ? { pessoas: [{ id: "p", nome: "Marcos Lima", email: "m@empresa.com", papel: "owner", ultimo_acesso: null as null }], uso: { whatsapp: 30, instagram: 0, email: 0, ligacao: 0, orcamento: 1 }, registro: [] as object[] } : null, error: null as null };
      return Object.assign(Promise.resolve(r), { throwOnError: async () => r });
    },
    channel: () => { const c = { on: (_e: string, _f: object, fn: () => void) => { aviso.mudou = fn; return c; }, subscribe: () => c }; return c; },
    removeChannel: async () => {},
  },
}));
const quem = { user: { id: "eu", email: "dono@plataforma.com" }, profile: { id: "eu", org_id: "org" }, isAdmin: true, loading: false, profileStatus: "ready", refreshProfile, signOut: vi.fn() };
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => quem }));

import { AcessoSuspenso } from "@/components/layout/AcessoSuspenso";
import { RequireDono } from "@/components/layout/RequireDono";
import { SeDesligado } from "@/components/padrao";
import { useAcesso, useAcessoAoVivo } from "@/hooks/queries/useAcesso";
import { lerAcesso, LIVRE } from "@/lib/api/acesso";
import { nomeDaEmpresa, plataformaApi, situacaoDe } from "@/lib/api/plataforma";
import Plataforma from "@/pages/Plataforma";

const montar = (ui: React.ReactNode, rota = "/plataforma") => {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { cache, ...render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={[rota]}>{ui}</MemoryRouter></QueryClientProvider>) };
};
const chamou = (nome: string) => rpc.mock.calls.filter(([n]) => n === nome).map(([, p]) => p);
beforeEach(() => { cadastros = { data: [cadastro("a", { perfil, marca: { logo: "https://x.dev/logo.png", cor: "#c2417a" }, documento: { cnpj: "12345678000195" } }), cadastro("b", { perfil: { ramo: "Imóveis" } }), cadastro("c")], error: null }; rpc.mockClear(); refreshProfile.mockClear(); acesso.valor = { plataforma: true }; acesso.erro = null; empresas = [empresa("a", "Studio Aurora"), empresa("b", "Casa Primavera", { ultimo_acesso: null }), empresa("c", "Minha Empresa", { bloqueada: true, recado: "Pagamento em aberto" })]; });

describe("quem entra", () => {
  const rotas = <Routes><Route element={<RequireDono />}><Route path="/plataforma" element={<p>painel</p>} /></Route><Route path="/dashboard" element={<p>início</p>} /></Routes>;
  it("só a conta que opera a plataforma; qualquer outra, nem quem administra a própria empresa", async () => {
    const { cache, unmount } = montar(rotas);
    expect(screen.getByText("início")).toBeTruthy();
    unmount();
    cache.clear();
    const de = new QueryClient(); de.setQueryData(["acesso", "eu"], { ...LIVRE, plataforma: true });
    render(<QueryClientProvider client={de}><MemoryRouter initialEntries={["/plataforma"]}>{rotas}</MemoryRouter></QueryClientProvider>);
    expect(screen.getByText("painel")).toBeTruthy();
  });
  it("banco sem a função libera; resposta estranha não bloqueia nem dá a plataforma a ninguém", async () => {
    acesso.valor = null; acesso.erro = { code: "PGRST202" };
    expect(await lerAcesso()).toEqual(LIVRE);
    acesso.erro = null; acesso.valor = { bloqueada: "sim", plataforma: 1, desligados: ["whatsapp", "outro"] };
    expect(await lerAcesso()).toEqual({ ...LIVRE, desligados: ["whatsapp"] });
  });
});

function Casca() { useAcessoAoVivo(); const a = useAcesso(); return a.bloqueada ? <AcessoSuspenso recado={a.recado} /> : <p>CRM</p>; }
describe("quem foi bloqueado", () => {
  it("sai na hora em que é bloqueado, com o recado, e volta sozinho quando é liberado", async () => {
    acesso.valor = {};
    montar(<Casca />);
    expect(await screen.findByText("CRM")).toBeTruthy();
    acesso.valor = { bloqueada: true, recado: "Pagamento em aberto" };
    aviso.mudou();
    expect(await screen.findByRole("heading", { name: "Acesso suspenso" })).toBeTruthy();
    expect(screen.getByText("Pagamento em aberto")).toBeTruthy();
    acesso.valor = {};
    aviso.mudou();
    expect(await screen.findByText("CRM")).toBeTruthy();
    await waitFor(() => expect(refreshProfile).toHaveBeenCalled());
  });
  it("com um recurso desligado, a tela diz qual e a quem pedir", async () => {
    acesso.valor = { desligados: ["whatsapp"] };
    montar(<><SeDesligado recurso="whatsapp" /><SeDesligado recurso="email" /></>);
    expect(await screen.findByText("O WhatsApp está desligado para a sua empresa.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Falar com o suporte" }).getAttribute("href")).toMatch(/^mailto:/);
    expect(screen.queryByText(/O e-mail está desligado/)).toBeNull();
  });
});

describe("a página", () => {
  const cartoes = () => [...document.querySelectorAll<HTMLElement>("button.vx-card")];
  const abrirAba = async (nome: string) => fireEvent.click(await screen.findByRole("tab", { name: nome }));
  it("conta por situação, filtra ao tocar no número e acha por e-mail e por ramo", async () => {
    montar(<Plataforma />);
    await waitFor(() => expect(cartoes()).toHaveLength(3));
    // Quem se cadastrou sem dizer o nome da empresa aparece com o nome da pessoa.
    expect(cartoes().some((c) => within(c).queryByText("Empresa de Marcos Lima"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Bloqueadas/ }));
    await waitFor(() => expect(cartoes()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: /^Empresas/ }));
    for (const termo of ["b@empresa", "imov"]) {
      fireEvent.change(screen.getByLabelText("Buscar empresas clientes"), { target: { value: termo } });
      await waitFor(() => expect(cartoes()).toHaveLength(1));
      expect(within(cartoes()[0]).getByText("Casa Primavera")).toBeTruthy();
    }
  });
  it("diz quem ainda não preencheu o cadastro, e filtra por isso", async () => {
    montar(<Plataforma />);
    fireEvent.click(await screen.findByRole("button", { name: /^Sem cadastro/ }));
    await waitFor(() => expect(cartoes()).toHaveLength(1));
    expect(within(cartoes()[0]).getByText("Ainda não preencheu o cadastro")).toBeTruthy();
  });
  it("em lista, uma linha por empresa", async () => {
    montar(<Plataforma />, "/plataforma?modo=lista");
    expect(await screen.findAllByRole("row")).toHaveLength(4);
  });
  it("quando a consulta falha, nenhum número aparece como zero", async () => {
    vi.spyOn(plataformaApi, "empresas").mockRejectedValueOnce(new Error("caiu"));
    montar(<Plataforma />);
    expect(await screen.findByRole("button", { name: "Tentar novamente" })).toBeTruthy();
    expect(screen.queryByText("Ativas")).toBeNull();
  });
  it("bloqueia com recado só depois de confirmar", async () => {
    montar(<Plataforma />, "/plataforma?id=a");
    await abrirAba("Acesso");
    fireEvent.click(await screen.findByRole("button", { name: "Bloquear" }));
    expect(chamou("plataforma_bloquear")).toEqual([]);
    fireEvent.change(screen.getByLabelText("Recado para o cliente"), { target: { value: " Fale com a gente " } });
    fireEvent.click(screen.getByRole("button", { name: "Bloquear empresa" }));
    await waitFor(() => expect(chamou("plataforma_bloquear")).toEqual([{ _org: "a", _bloqueada: true, _recado: "Fale com a gente" }]));
  });
  it("libera, desliga um recurso e muda o limite da IA", async () => {
    const { unmount } = montar(<Plataforma />, "/plataforma?id=c");
    fireEvent.click(await screen.findByRole("button", { name: "Liberar" }));
    await waitFor(() => expect(chamou("plataforma_bloquear")).toEqual([{ _org: "c", _bloqueada: false, _recado: undefined }]));
    unmount();
    montar(<Plataforma />, "/plataforma?id=a");
    await abrirAba("Acesso");
    fireEvent.click(await screen.findByRole("switch", { name: "WhatsApp" }));
    await waitFor(() => expect(chamou("plataforma_recurso")).toEqual([{ _org: "a", _recurso: "whatsapp", _ligado: false }]));
    fireEvent.change(screen.getByLabelText("Sugestões por mês"), { target: { value: "2500" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    await waitFor(() => expect(chamou("plataforma_ia")).toEqual([{ _org: "a", _ligada: true, _sugestoes: 2500, _agente: 300 }]));
  });
  it("a ficha cadastral mostra o que a empresa contou, com o WhatsApp a um toque", async () => {
    montar(<Plataforma />, "/plataforma?id=a");
    expect(await screen.findByText("O que a empresa contou")).toBeTruthy();
    expect(screen.getByRole("link", { name: "(11) 98765-4321" }).getAttribute("href")).toBe("https://wa.me/5511987654321");
    for (const texto of ["2 a 5 pessoas", "Real (R$)", "12.345.678/0001-95"]) expect(screen.getByText(texto)).toBeTruthy();
    const ficha = within(screen.getByRole("tabpanel", { name: "Cadastro" }));
    for (const texto of ["Comércio", "Planilha", "Cliente esquecido", "WhatsApp", "Site"]) expect(ficha.getAllByText(texto).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Falta responder|não preencheu o cadastro\./)).toBeNull();
  });
  it("a ficha diz o que falta e já deixa pronto o pedido", async () => {
    const { unmount } = montar(<Plataforma />, "/plataforma?id=b");
    expect(await screen.findByText(/^Falta responder: WhatsApp, tamanho da equipe, .* e o que mais atrapalha\.$/)).toBeTruthy();
    const pedido = screen.getByRole("link", { name: "Pedir por e-mail" }).getAttribute("href")!;
    expect(pedido).toMatch(/^mailto:b@empresa\.com\?subject=/);
    expect(decodeURIComponent(pedido)).toContain("/setup");
    expect(screen.getAllByText("Não respondeu").length).toBeGreaterThan(3);
    unmount();
    // Bloqueada: antes de pedir cadastro, resolve-se o acesso.
    montar(<Plataforma />, "/plataforma?id=c");
    expect(await screen.findByText(/Ninguém desta empresa consegue entrar/)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Pedir/ })).toBeNull();
  });
  it("com o banco sem a função nova, nada acusa a empresa de não ter preenchido", async () => {
    cadastros = { data: null, error: { code: "PGRST202" } };
    montar(<Plataforma />, "/plataforma?id=a");
    expect(await screen.findByText("A conta")).toBeTruthy();
    expect(screen.queryByText(/cadastro\.?$/i, { selector: ":not([role=tab])" })).toBeNull();
    expect(screen.queryByText("O que a empresa contou")).toBeNull();
  });
  it("com uma empresa só a ficha abre, sem setas para a vizinha que não existe", async () => {
    empresas = [empresa("a", "Studio Aurora")];
    montar(<Plataforma />, "/plataforma?id=a");
    expect(await screen.findByRole("heading", { name: "O que a empresa contou" })).toBeTruthy();
    expect(screen.queryByText(/caiu/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Próxima ficha" })).toBeNull();
  });
  it("situação e nome", () => {
    const agora = Date.parse("2026-12-20T00:00:00Z");
    expect(situacaoDe({ bloqueada: false, ultimo_acesso: "2026-12-14T00:00:00Z" }, agora)).toBe("ativa");
    expect(situacaoDe({ bloqueada: false, ultimo_acesso: "2026-12-10T00:00:00Z" }, agora)).toBe("parada");
    expect(situacaoDe({ bloqueada: true, ultimo_acesso: "2026-12-19T00:00:00Z" }, agora)).toBe("bloqueada");
    expect(nomeDaEmpresa({ nome: "Minha Empresa", dono_nome: null })).toBe("Sem nome");
  });
});
