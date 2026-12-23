// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { gravar, chamar, estado } = vi.hoisted(() => ({ gravar: vi.fn(), chamar: vi.fn(), estado: { linha: null as object | null, chave: null as string | null } }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org-a" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/hooks/queries/useAtendimento", () => ({ useCanaisConectados: () => ({ data: { whatsapp: false, instagram: false } }) }));
vi.mock("@/hooks/queries/useMembers", () => ({ useMembers: () => ({ data: [{ id: "u1", name: "Bia", email: "" }] }) }));
vi.mock("@/hooks/queries/useOrganizacao", () => ({ useOrganizacao: () => ({ data: { nome: "Loja", settings: {} } }) }));
vi.mock("@/lib/api/funcoes", () => ({ chamarFuncao: chamar }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: () => ({ throwOnError: async () => ({ data: [{ ligado: false, pausa_horas: 24, chave: estado.chave }] }) }),
    from: () => {
      const q = { select: () => q, eq: () => q, maybeSingle: () => q, upsert: (...a: unknown[]) => { gravar(...a); return q; }, throwOnError: async () => ({ data: estado.linha }) };
      return q;
    },
  },
}));
import { AtendenteTab } from "@/components/atendente/AtendenteTab";

const abrir = async () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AtendenteTab /></QueryClientProvider></MemoryRouter>);
  await screen.findByText("Responder o WhatsApp sozinho");
};
const teste = () => screen.getByRole("region", { name: "Testar o atendente" });
const dizer = (t: string) => { fireEvent.change(within(teste()).getByLabelText("Mensagem do cliente"), { target: { value: t } }); fireEvent.click(within(teste()).getByRole("button", { name: "Enviar no teste" })); };

describe("montar o atendimento automático", () => {
  beforeEach(() => { sessionStorage.clear(); gravar.mockClear(); chamar.mockReset(); estado.linha = null; estado.chave = null; });

  it("nada é gravado até salvar, e salvar não liga sozinho", async () => {
    await abrir();
    expect(screen.queryByText("Alterações não salvas")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Menu de opções" }));
    fireEvent.change(screen.getByLabelText("Opção 1"), { target: { value: "Comprar" } });
    expect(gravar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(gravar).toHaveBeenCalled());
    expect(gravar.mock.calls[0][0]).toMatchObject({ org_id: "org-a", ligado: false, config: { menu: { ligado: true, opcoes: expect.arrayContaining([expect.objectContaining({ titulo: "Comprar" })]) } } });
  });
  it("o teste responde com o que está na tela, antes de salvar, sem enviar nada", async () => {
    await abrir();
    dizer("Oi");
    expect(await within(teste()).findByText(/Aqui é da Loja/)).toBeTruthy();
    expect(chamar).not.toHaveBeenCalled(); expect(gravar).not.toHaveBeenCalled();
  });
  it("com IA, o teste pergunta à função; sem chave, a tela diz o que falta", async () => {
    await abrir();
    fireEvent.click(screen.getByRole("switch", { name: "Atendente com IA" }));
    expect(await screen.findByText("Falta a chave da IA para ela responder.")).toBeTruthy();
  });
  it("com IA e chave, mostra a resposta dela", async () => {
    estado.chave = "propria"; estado.linha = { ligado: true, respostas: 0, ultima_em: null, ultimo_erro: null, config: { boas_vindas: { ligado: false }, ia: { ligado: true } } };
    chamar.mockResolvedValue({ resposta: "Custa 10.", passar: false, resumo: "" });
    await abrir();
    await waitFor(() => expect(screen.queryByText(/Falta a chave/)).toBeNull());
    dizer("Quanto custa?");
    expect(await within(teste()).findByText("Custa 10.")).toBeTruthy();
    expect(chamar).toHaveBeenCalledWith("atendente", expect.objectContaining({ acao: "testar", conversa: [{ quem: "cliente", texto: "Quanto custa?" }] }));
  });
  it("sem módulo que responda não dá para ligar, e o que falta conectar aparece", async () => {
    await abrir();
    expect(screen.getByRole("link", { name: "Conectar" }).getAttribute("href")).toBe("/settings/integrations");
    fireEvent.click(screen.getByRole("switch", { name: "Boas-vindas" }));
    expect((screen.getByRole("switch", { name: "Responder o WhatsApp sozinho" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("banco do atendente", () => {
  const sql = readFileSync("supabase/migrations/20261223120000_atendente.sql", "utf8");
  it("toda tabela tem RLS, e a chave da IA não chega ao navegador", () => {
    for (const t of ["atendentes", "atendente_secrets", "atendente_conversas"]) expect(sql).toMatch(new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY`));
    expect(sql).toMatch(/REVOKE ALL ON [^;]*atendente_secrets[^;]*FROM[^;]*authenticated/);
  });
  it("robô não conta como primeira resposta de pessoa nas métricas", () => {
    expect(sql).toContain("whatsapp_das_pessoas");
    expect(readFileSync("supabase/functions/process-automation/index.ts", "utf8")).toContain('automatica: "sequencia"');
  });
});
