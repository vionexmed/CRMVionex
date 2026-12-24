// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;
const m = vi.hoisted(() => ({
  organizacao: { nome: "", settings: {} as Record<string, unknown> }, funis: [] as object[], salvar: vi.fn(), inserir: vi.fn(), signOut: vi.fn(async () => {}),
  usuario: { id: "eu", user_metadata: {} as Record<string, unknown> }, perfil: { id: "eu", name: "Paula Ramos", onboarding_completed: false }, papel: "owner",
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: m.usuario, profile: m.perfil, role: m.papel, refreshProfile: async () => {}, signOut: m.signOut }) }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org" }) }));
vi.mock("@/hooks/queries/useOrganizacao", () => ({ useOrganizacao: () => ({ data: m.organizacao }), useSalvarOrganizacao: () => ({ mutateAsync: m.salvar }) }));
vi.mock("@/hooks/queries/usePipelines", () => ({ usePipelines: () => ({ data: m.funis }) }));
vi.mock("@/integrations/supabase/client", () => {
  const resposta = (data: unknown) => { const r = Promise.resolve({ data, error: null as null }); return Object.assign(r, { select: () => Object.assign(r, { single: () => r }), eq: () => r }); };
  return { supabase: {
    rpc: () => resposta(null),
    from: (tabela: string) => ({ insert: (v: Linha | Linha[]) => { m.inserir(tabela, v); return resposta({ id: "f1" }); }, update: (v: Linha) => { m.inserir(tabela, v); return resposta([{ id: "eu" }]); } }),
  } };
});

import { OnboardingModal } from "@/components/onboarding/OnboardingModal";
import { FUNIS } from "@/components/onboarding/funis";
import { ICONES_DO_PERFIL } from "@/components/onboarding/icones-do-perfil";
import { ANOTADOS, CANAIS, DORES, funilDoRamo, lerPerfil, PERFIL_VAZIO, proximosPassos, RAMOS } from "@/lib/perfil-da-empresa";

const Onde = () => <output>{useLocation().pathname}</output>;
const abrir = (rota = "/dashboard") => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[rota]}><OnboardingModal /><Onde /></MemoryRouter></QueryClientProvider>);
const continuar = () => fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
const tocar = (...opcoes: string[]) => { for (const o of opcoes) fireEvent.click(screen.getByLabelText(o)); };
const NASCEU = { timezone: "America/Sao_Paulo", currency: "BRL" };

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  m.salvar.mockReset().mockResolvedValue(undefined); m.inserir.mockClear(); m.signOut.mockClear();
  m.organizacao = { nome: "Minha Empresa", settings: { ...NASCEU } }; m.funis = []; m.papel = "owner";
  m.usuario.user_metadata = {}; m.perfil.onboarding_completed = false;
});

describe("a conta nova conta quem é a empresa", () => {
  it("abre no nome da empresa, mesmo com a moeda que toda conta já traz de fábrica", () => {
    abrir();
    expect((screen.getByLabelText("Nome da empresa") as HTMLInputElement).value).toBe("");
    continuar();
    expect(screen.getByText("Escreva o nome da empresa.")).toBeTruthy();
    expect(m.salvar).not.toHaveBeenCalled();
  });

  it("vai do nome ao funil sugerido, e cada resposta fica guardada", async () => {
    m.usuario.user_metadata = { empresa: "Studio Aurora" };
    abrir();
    expect((screen.getByLabelText("Nome da empresa") as HTMLInputElement).value).toBe("Studio Aurora");
    fireEvent.change(screen.getByLabelText("WhatsApp da empresa (opcional)"), { target: { value: "(11) 98765-4321" } });
    continuar();
    await waitFor(() => expect(m.salvar).toHaveBeenCalledWith({ nome: "Studio Aurora", settings: expect.objectContaining({
      currency: "BRL", perfil: expect.objectContaining({ whatsapp: "+5511987654321" }), empresa: expect.objectContaining({ telefone: "(11) 98765-4321" }),
    }) }));

    await screen.findByRole("heading", { name: "O que vocês fazem?" });
    continuar();
    expect(screen.getByText("Escolha o que mais se parece.")).toBeTruthy();
    tocar("Tecnologia", "2 a 5");
    continuar();

    await screen.findByRole("heading", { name: "Como é a rotina?" });
    continuar();
    expect(screen.getAllByText("Escolha uma opção.")).toHaveLength(3);
    tocar("WhatsApp", "Site", "Planilha", "Cliente esquecido");
    continuar();
    await waitFor(() => expect(m.salvar).toHaveBeenLastCalledWith({ settings: { perfil: { ramo: "Tecnologia", equipe: "2 a 5", canais: ["WhatsApp", "Site"], anotados: "Planilha", dor: "Cliente esquecido", whatsapp: "+5511987654321" } } }));

    await screen.findByRole("heading", { name: "Como vocês vendem?" });
    const primeiro = screen.getAllByRole("radio")[0] as HTMLInputElement;
    expect([primeiro.value, primeiro.checked]).toEqual(["assinaturas", true]);
    fireEvent.click(screen.getByRole("button", { name: "Criar funil" }));
    await screen.findByRole("heading", { name: "Tudo pronto" });
    expect(m.inserir.mock.calls.find(([t]) => t === "pipeline_stages")![1]).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: /Convidar a equipe/ }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("/team"));
    expect(m.inserir).toHaveBeenCalledWith("profiles", { onboarding_completed: true });
  });

  it("aceita um ramo que não está na lista", async () => {
    m.organizacao = { nome: "Som e Luz", settings: { ...NASCEU, perfil: {} } };
    abrir();
    tocar("Só eu", "Outro");
    continuar();
    expect(screen.getByText("Escreva o que a empresa faz.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Qual ramo"), { target: { value: " Aluguel de som " } });
    continuar();
    await waitFor(() => expect(m.salvar.mock.calls[0][0].settings.perfil.ramo).toBe("Aluguel de som"));
  });
});

describe("ninguém fica preso", () => {
  it("antes do nome só dá para sair; se salvar falhar, dá para deixar para depois", async () => {
    m.salvar.mockRejectedValue({ message: "caiu" });
    m.usuario.user_metadata = { empresa: "Studio Aurora" };
    abrir();
    expect(screen.queryByRole("button", { name: "Responder depois" })).toBeNull();
    expect(screen.getByRole("button", { name: "Sair" })).toBeTruthy();
    continuar();
    fireEvent.click(await screen.findByRole("button", { name: "Responder depois" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(m.inserir).not.toHaveBeenCalledWith("profiles", expect.anything());
  });
  it("quem já respondeu volta ao ponto certo, sem refazer o que está pronto", () => {
    m.organizacao = { nome: "Studio Aurora", settings: { ...NASCEU, perfil: { ramo: "Comércio", equipe: "Só eu" } } };
    const { unmount } = abrir();
    expect(screen.getByRole("heading", { name: "Como é a rotina?" })).toBeTruthy();
    unmount();
    m.organizacao.settings.perfil = { ramo: "Comércio", equipe: "Só eu", dor: "Falta de números" }; m.funis = [{ id: "f" }];
    abrir();
    expect(screen.getByRole("heading", { name: "Tudo pronto" })).toBeTruthy();
  });
  it("só o proprietário vê, e só uma vez, a não ser que peça", () => {
    m.papel = "admin";
    const { unmount } = abrir();
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    m.papel = "owner"; m.perfil.onboarding_completed = true;
    const segunda = abrir();
    expect(screen.queryByRole("dialog")).toBeNull();
    segunda.unmount();
    abrir("/dashboard?configurar=1");
    expect(within(screen.getByRole("dialog")).getByLabelText("Nome da empresa")).toBeTruthy();
  });
});

describe("as respostas mudam o que vem depois", () => {
  it("quem está na planilha começa trazendo contatos; quem demora a responder, pela resposta automática", () => {
    expect(proximosPassos({ ...PERFIL_VAZIO, equipe: "6 a 15", canais: ["WhatsApp"], anotados: "Planilha", dor: "Falta de números" })).toEqual(["importar", "whatsapp", "meta", "equipe"]);
    expect(proximosPassos({ ...PERFIL_VAZIO, equipe: "Só eu", canais: ["Site"], anotados: "Papel ou memória", dor: "Demora para responder" })).toEqual(["resposta", "importar", "email"]);
  });
  it("todo ramo da lista leva a um funil que existe", () => {
    for (const ramo of [...RAMOS, "qualquer coisa"]) expect(FUNIS.map((f) => f.id), ramo).toContain(funilDoRamo(ramo));
  });
  it("toda opção com desenho tem o seu", () => {
    for (const o of [...RAMOS, ...CANAIS, ...ANOTADOS, ...DORES]) expect(ICONES_DO_PERFIL[o], o).toBeTruthy();
  });
  it("resposta gravada fora do formato não quebra a tela", () => {
    for (const lixo of [null, undefined, "x", 3, [], { ramo: 1, canais: "WhatsApp" }] as unknown[]) expect(lerPerfil(lixo)).toEqual(PERFIL_VAZIO);
    expect(lerPerfil({ canais: ["Site", 2, null] }).canais).toEqual(["Site"]);
  });
});

it("o banco batiza a empresa com o nome do cadastro, curto e em uma linha, e o convite continua mandando mais", () => {
  const sql = readFileSync("supabase/migrations/20261229100000_perfil_da_empresa.sql", "utf8");
  expect(sql).toMatch(/v_empresa text := NULLIF\(left\(btrim\(regexp_replace\(/);
  expect(sql.indexOf("FROM public.invitations")).toBeLessThan(sql.indexOf("COALESCE(v_empresa, 'Minha Empresa')"));
  // O que a empresa contou só sai para quem opera a plataforma.
  expect(sql.indexOf("exigir_dono_da_plataforma")).toBeLessThan(sql.indexOf("settings -> 'perfil'"));
});
