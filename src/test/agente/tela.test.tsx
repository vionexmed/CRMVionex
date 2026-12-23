// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Evento, MensagemDoAgente } from "@/lib/api/agente";

const m = vi.hoisted(() => ({
  perguntarAoAgente: vi.fn(), iaLigada: vi.fn(), celular: false,
  api: { conversas: vi.fn(), mensagens: vi.fn(), excluir: vi.fn(), decidir: vi.fn(), criarTarefas: vi.fn(), apagarTarefas: vi.fn(), etapasDosNegocios: vi.fn(), quemAltera: vi.fn(), definirQuemAltera: vi.fn() },
}));
vi.mock("@/lib/api/agente", () => ({ perguntarAoAgente: m.perguntarAoAgente, agenteApi: m.api }));
vi.mock("@/lib/api/assistente", () => ({ iaLigada: m.iaLigada }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "a" }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => m.celular }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" }, profile: { name: "Lia Campos" }, isAdmin: true }) }));

const { ProvedorDoAgente } = await import("@/components/agente/ProvedorDoAgente");
const { PainelDoAgente } = await import("@/components/agente/PainelDoAgente");
const { BotaoDoAgente } = await import("@/components/agente/BotaoDoAgente");
const { porDia } = await import("@/components/agente/por-dia");
const { registroDaTela, sugestoes } = await import("@/components/agente/agente");
const Agente = (await import("@/pages/Agente")).default;

const NEGOCIO = "00000000-0000-4000-8000-000000000010";
const resposta = (o: Partial<MensagemDoAgente> = {}): MensagemDoAgente => ({ id: "r1", quem: "agente", texto: `Veja [Site](negocio:${NEGOCIO})`, acao: null, acao_estado: null, created_at: new Date().toISOString(), ...o });
const tarefa = { titulo: "Ligar", tipo: "call" as const, prazo: "2026-12-24T09:00:00-03:00", responsavel: "eu", contato: null as string | null, empresa: null as string | null, negocio: NEGOCIO, observacao: null as string | null };
const cartao = resposta({ texto: "", acao_estado: "aguardando", acao: { tipo: "tarefas", titulo: "Criar uma tarefa", linhas: ["Ligar · Site"], dados: [tarefa] } });

const Endereco = () => <output data-testid="endereco">{useLocation().pathname + useLocation().search}</output>;
const abrir = (rota = "/dashboard") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[rota]}><ProvedorDoAgente>
      <Endereco />
      <Routes><Route path="/dashboard" element={<BotaoDoAgente recorte="Este mês, toda a equipe" />} /><Route path="/agente" element={<Agente />} /><Route path="*" element={<p>outra</p>} /></Routes>
      <PainelDoAgente />
    </ProvedorDoAgente></MemoryRouter>
  </QueryClientProvider>);
const campo = () => screen.findByLabelText("Pergunte ou peça algo ao agente") as Promise<HTMLTextAreaElement>;
const perguntar = async (t: string) => { fireEvent.change(await campo(), { target: { value: t } }); fireEvent.keyDown(await campo(), { key: "Enter" }); };

beforeEach(() => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  m.celular = false;
  m.iaLigada.mockReset().mockResolvedValue(true);
  m.perguntarAoAgente.mockReset().mockResolvedValue(resposta());
  for (const f of Object.values(m.api)) f.mockReset();
  m.api.conversas.mockResolvedValue([]);
  m.api.mensagens.mockResolvedValue([]);
  m.api.decidir.mockResolvedValue(true);
  m.api.criarTarefas.mockResolvedValue(["t1"]);
  sessionStorage.clear(); localStorage.clear();
});
afterEach(cleanup);

describe("perguntar sem sair da tela", () => {
  it("fora do plano não há botão nem página", async () => {
    m.iaLigada.mockResolvedValue(false);
    abrir();
    await waitFor(() => expect(m.iaLigada).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Perguntar ao agente" })).toBeNull();
    cleanup();
    abrir("/agente");
    expect(await screen.findByText(/não faz parte do plano/)).toBeTruthy();
  });

  it("o botão abre ao lado, e a pergunta leva a tela e o período que a pessoa vê", async () => {
    let contar: (e: Evento) => void = () => {}, terminar: (r: MensagemDoAgente) => void = () => {};
    m.perguntarAoAgente.mockImplementation((_: unknown, f: (e: Evento) => void) => { contar = f; return new Promise((ok) => { terminar = ok; }); });
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Perguntar ao agente" }));
    fireEvent.click(await screen.findByRole("button", { name: "O que mudou neste período?" }));
    expect(m.perguntarAoAgente.mock.calls[0][0]).toMatchObject({ pergunta: "O que mudou neste período?", tela: { pagina: "Início", recorte: "Este mês, toda a equipe", registro: null } });
    contar({ tipo: "passo", texto: "Somando as vendas" });
    expect(await screen.findByText("Somando as vendas…")).toBeTruthy();
    contar({ tipo: "texto", texto: "Dezembro está" });
    expect(await screen.findByText("Dezembro está")).toBeTruthy();
    terminar(resposta());
    expect((await screen.findByRole("link", { name: "Site" })).getAttribute("href")).toBe(`/deals/${NEGOCIO}`);
    expect(screen.getByTestId("endereco").textContent).toBe("/dashboard");
  });

  it("se falhar, diz o motivo e a pergunta volta ao campo", async () => {
    m.perguntarAoAgente.mockRejectedValue({ message: "A IA chegou ao limite deste mês." });
    abrir("/agente");
    await perguntar("Como estamos?");
    expect((await screen.findByRole("alert")).textContent).toContain("limite deste mês");
    expect((await campo()).value).toBe("Como estamos?");
  });

  it("no celular, abre a página em vez do painel", async () => {
    m.celular = true;
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Perguntar ao agente" }));
    await waitFor(() => expect(screen.getByTestId("endereco").textContent).toBe("/agente"));
  });
});

describe("o cartão de ação", () => {
  const comCartao = async () => { m.perguntarAoAgente.mockResolvedValue(cartao); abrir("/agente"); await perguntar("Crie uma tarefa"); return within(await screen.findByRole("region", { name: "Criar uma tarefa" })); };

  it("nada é gravado antes do clique, e depois dele os botões somem", async () => {
    const c = await comCartao();
    expect(m.api.criarTarefas).not.toHaveBeenCalled();
    fireEvent.click(c.getByRole("button", { name: "Criar" }));
    expect(await c.findByText("Criado")).toBeTruthy();
    expect(m.api.decidir.mock.calls).toEqual([["r1", "feita"]]);
    expect(m.api.criarTarefas).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ org_id: "a", user_id: "eu", title: "Ligar", deal_id: NEGOCIO })]);
    expect(c.queryByRole("button")).toBeNull();
  });

  it("já respondido noutra aba, não faz de novo", async () => {
    m.api.decidir.mockResolvedValue(false);
    const c = await comCartao();
    fireEvent.click(c.getByRole("button", { name: "Criar" }));
    await waitFor(() => expect(m.api.decidir).toHaveBeenCalled());
    expect(m.api.criarTarefas).not.toHaveBeenCalled();
  });

  it("se a gravação falhar, o cartão volta a valer", async () => {
    m.api.criarTarefas.mockRejectedValue({ message: "sem rede" });
    const c = await comCartao();
    fireEvent.click(c.getByRole("button", { name: "Criar" }));
    await waitFor(() => expect(m.api.decidir.mock.calls).toEqual([["r1", "feita"], ["r1", "aguardando"]]));
    expect(await c.findByRole("button", { name: "Criar" })).toBeTruthy();
  });

  it("cancelar não grava nada", async () => {
    const c = await comCartao();
    fireEvent.click(c.getByRole("button", { name: "Cancelar" }));
    expect(await c.findByText("Cancelado")).toBeTruthy();
    expect(m.api.criarTarefas).not.toHaveBeenCalled();
  });
});

describe("as conversas guardadas", () => {
  it("ficam em hoje, ontem, últimos 7 dias e antes", () => {
    const c = (id: string, atualizada_em: Date) => ({ id, titulo: id, atualizada_em: atualizada_em.toISOString() });
    const agora = new Date(2026, 11, 23, 10);
    const g = porDia([c("a", new Date(2026, 11, 23, 0, 1)), c("b", new Date(2026, 11, 22, 23)), c("c", new Date(2026, 11, 17)), c("d", new Date(2026, 10, 1))], agora);
    expect(g.map((x) => [x.rotulo, x.conversas.map((y) => y.id)])).toEqual([["Hoje", ["a"]], ["Ontem", ["b"]], ["Últimos 7 dias", ["c"]], ["Antes", ["d"]]]);
  });

  it("abrir uma muda o endereço, e uma nova começa vazia", async () => {
    m.api.conversas.mockResolvedValue([{ id: "c1", titulo: "Vendas de dezembro", atualizada_em: new Date().toISOString() }]);
    m.api.mensagens.mockResolvedValue([resposta({ id: "x", texto: "Resposta guardada" })]);
    abrir("/agente");
    fireEvent.click(await screen.findByRole("button", { name: "Vendas de dezembro" }));
    expect(await screen.findByText("Resposta guardada")).toBeTruthy();
    expect(screen.getByTestId("endereco").textContent).toBe("/agente?conversa=c1");
    fireEvent.click(screen.getByRole("button", { name: "Nova conversa" }));
    expect(await screen.findByText("Como posso ajudar, Lia?")).toBeTruthy();
    expect(screen.getByTestId("endereco").textContent).toBe("/agente");
  });
});

describe("o que a pessoa tem na frente", () => {
  it("lê o registro do endereço, e as sugestões seguem", () => {
    expect(registroDaTela(`/deals/${NEGOCIO}`, "")).toEqual({ tipo: "negocio", id: NEGOCIO });
    expect(registroDaTela("/contacts", `?id=${NEGOCIO}`)).toEqual({ tipo: "contato", id: NEGOCIO });
    expect(registroDaTela("/deals/novo", "")).toBeNull();
    expect(sugestoes(`/deals/${NEGOCIO}`, "", null)[0]).toBe("Resuma este negócio");
    expect(sugestoes("/dashboard", "", "Este mês")[0]).toBe("O que mudou neste período?");
  });
});
