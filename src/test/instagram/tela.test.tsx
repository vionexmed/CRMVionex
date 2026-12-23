// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;
const { banco, chamar } = vi.hoisted(() => ({
  banco: { fluxos: [] as Linha[], conta: null as Linha | null, atendente: null as Linha | null, gravou: [] as [string, string, Linha][] }, chamar: vi.fn(),
}));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org-a" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/hooks/queries/useMembers", () => ({ useMembers: () => ({ data: [] as Linha[] }) }));
vi.mock("@/hooks/queries/usePipelines", () => ({ usePipelines: () => ({ data: [] as Linha[] }), usePipelineStages: () => ({ data: [] as Linha[] }) }));
vi.mock("@/hooks/queries/useOrganizacao", () => ({ useOrganizacao: () => ({ data: { nome: "Loja", settings: {} } }) }));
vi.mock("@/lib/api/funcoes", () => ({ chamarFuncao: chamar }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (nome: string) => ({ throwOnError: async () => ({ data: nome === "estado_do_atendente" ? [{ ligado: false, pausa_horas: 24, chave: null as string | null }] : [] }) }),
    from: (tabela: string) => {
      let um = false, id: unknown, criada: Linha | null = null;
      const ler = () => {
        if (criada) return criada;
        if (tabela === "instagram_connections") return banco.conta;
        if (tabela === "atendentes") return banco.atendente;
        return um ? banco.fluxos.find((f) => f.id === id) ?? null : banco.fluxos;
      };
      const grava = (oque: string) => (linha: Linha) => { banco.gravou.push([tabela, oque, linha]); if (oque === "insert") banco.fluxos.push(criada = { ligado: false, ultimo_erro: null, id: "novo", ...linha }); return q; };
      const q = {
        select: () => q, order: () => q, limit: () => q, insert: grava("insert"), upsert: grava("upsert"),
        update: (l: Linha) => { grava("update")(l); return q; }, delete: () => grava("delete")({}),
        eq: (c: string, v: unknown) => { if (c === "id") { id = v; const [t, o, l] = banco.gravou.at(-1) ?? []; if (t === tabela && o === "update") Object.assign(banco.fluxos.find((f) => f.id === v) ?? {}, l); } return q; },
        single: () => { um = true; return q; }, maybeSingle: () => { um = true; return q; },
        throwOnError: async () => ({ data: ler() }), then: (ok: (r: unknown) => void) => ok({ data: ler(), error: null }),
      };
      return q;
    },
  },
}));
vi.mock("@/components/atendente/Quadro", () => ({
  Quadro: ({ fluxo, escolher }: { fluxo: Fluxo; escolher: (id: string) => void }) => <ul aria-label="Quadro">{fluxo.blocos.map((b) => <li key={b.id}><button type="button" onClick={() => escolher(b.id)}>{b.id}</button></li>)}</ul>,
}));

import FluxoDoInstagram from "@/pages/FluxoDoInstagram";
import FluxosDoInstagram from "@/pages/FluxosDoInstagram";
import { MODELOS_DO_INSTAGRAM } from "@/components/atendente/modelos-do-instagram";
import { lerFluxo, novoBloco, novoGatilho, problemas, CONFIG_PADRAO, type Fluxo } from "@/lib/atendente";

const LISTA = "/atendimento/fluxo/instagram";
const abrir = (rota: string) => render(
  <MemoryRouter initialEntries={[rota]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Routes>
    <Route path={LISTA} element={<FluxosDoInstagram />} /><Route path={`${LISTA}/:id`} element={<FluxoDoInstagram />} />
  </Routes></QueryClientProvider></MemoryRouter>,
);
const botao = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const modelo = (id: string) => MODELOS_DO_INSTAGRAM.find((m) => m.id === id)!.fluxo;
const linha = (id: string, fluxo: Fluxo, m: Linha = {}): Linha => ({ id, nome: `Fluxo ${id}`, ligado: false, ultimo_erro: null, fluxo, ...m });
const dizer = (t: string) => { fireEvent.change(screen.getByLabelText("Mensagem do cliente"), { target: { value: t } }); fireEvent.click(botao("Enviar no teste")); };

/** O jsdom não rola nada, e a lista de opções pede. */
Element.prototype.scrollIntoView ??= () => {};
beforeEach(() => {
  sessionStorage.clear(); chamar.mockReset(); banco.gravou.length = 0; banco.fluxos = []; banco.atendente = null;
  banco.conta = { username: "loja", le_comentarios: true, ultimo_erro: null };
  chamar.mockResolvedValue({ publicacoes: [{ id: "p1", legenda: "Coleção nova", foto: null, tipo: "Reel" }] });
});

describe("modelos do Instagram", () => {
  it.each(MODELOS_DO_INSTAGRAM.map((m) => [m.nome, m] as const))("%s: sobrevive a gravar, e só falta o que é da empresa", (_, m) => {
    expect(lerFluxo(JSON.parse(JSON.stringify(m.fluxo)))).toEqual(m.fluxo);
    const faltas = problemas({ ...CONFIG_PADRAO, ia: { ...CONFIG_PADRAO.ia, sobre: "Loja" }, fluxo: m.fluxo }, true).map((p) => p.texto);
    expect(faltas.filter((t) => t !== "Falta o endereço do link." && !(m.id === "vazio" && t.startsWith("Ligue o início")))).toEqual([]);
  });
});

describe("lista de fluxos", () => {
  it("sem nenhum, começa por um modelo e abre o quadro dele, desligado", async () => {
    abrir(LISTA);
    fireEvent.click(await screen.findByRole("button", { name: /^Comentou, recebe o link/ }));
    await screen.findByRole("list", { name: "Quadro" });
    expect(banco.gravou[0]).toMatchObject(["instagram_fluxos", "insert", { org_id: "org-a", nome: "Comentou, recebe o link" }]);
    expect(banco.gravou[0][2]).not.toHaveProperty("ligado");
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false");
  });
  it("diz o que falta, quem responde antes, e não deixa ligar o que não anda", async () => {
    const direct = modelo("menu");
    banco.fluxos = [linha("a", direct, { ligado: true }), linha("b", direct, { ligado: true }), linha("c", { blocos: [novoBloco("inicio", "inicio")], ligacoes: [], gatilho: novoGatilho("direct") })];
    abrir(LISTA);
    expect(await screen.findByText("Não começa: “Fluxo a” responde antes.")).toBeTruthy();
    expect((screen.getByRole("switch", { name: "Ligar Fluxo c" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Desligar Fluxo b" }));
    await waitFor(() => expect(banco.gravou).toContainEqual(["instagram_fluxos", "update", { ligado: false }]));
  });
  it("conta antiga pede para reconectar só quando há fluxo de comentário", async () => {
    banco.conta = { username: "loja", le_comentarios: false, ultimo_erro: null };
    banco.fluxos = [linha("a", modelo("menu"))];
    const { unmount } = abrir(LISTA);
    await screen.findByText("Fluxo a"); expect(screen.queryByText(/Reconecte @loja/)).toBeNull(); unmount();
    banco.fluxos = [linha("a", modelo("comentou"))]; abrir(LISTA);
    expect(await screen.findByText(/Reconecte @loja/)).toBeTruthy();
  });
});

describe("um fluxo no quadro", () => {
  const editar = async (fluxo: Fluxo, m: Linha = {}) => { banco.fluxos = [linha("a", fluxo, m)]; abrir(`${LISTA}/a`); await screen.findByRole("list", { name: "Quadro" }); };

  it("escolher palavra, publicação e resposta pública grava no gatilho, e nada do WhatsApp", async () => {
    await editar(modelo("vazio"));
    fireEvent.click(botao("inicio"));
    fireEvent.change(screen.getByLabelText("Só se escrever"), { target: { value: "quero" } });
    fireEvent.click(await screen.findByRole("button", { name: "Reel: Coleção nova" }));
    fireEvent.click(botao("Responder em público"));
    fireEvent.change(screen.getByLabelText("Resposta 1"), { target: { value: "Te chamei!" } });
    fireEvent.click(botao("Salvar"));
    await waitFor(() => expect(botao("Salvar").disabled).toBe(true));
    expect(banco.gravou.map(([t]) => t)).toEqual(["instagram_fluxos"]);
    expect((banco.gravou[0][2].fluxo as Fluxo).gatilho).toMatchObject({ tipo: "comentario", palavras: "quero", publicacoes: [{ id: "p1", legenda: "Coleção nova" }], respostas: ["Te chamei!"] });
  });
  it("mexer no horário por aqui não troca nem liga o fluxo do WhatsApp", async () => {
    const doWhatsApp = { ...CONFIG_PADRAO, publico: "leads", fluxo: modelo("story") };
    banco.atendente = { ligado: false, config: doWhatsApp };
    await editar(modelo("menu"));
    fireEvent.click(botao("inicio"));
    fireEvent.click(screen.getByRole("combobox", { name: /Depois que o fluxo termina/ }));
    fireEvent.click(await screen.findByRole("option", { name: /1 hora/ }));
    fireEvent.click(botao("Salvar"));
    await waitFor(() => expect(banco.gravou.some(([t]) => t === "atendentes")).toBe(true));
    const [, , gravada] = banco.gravou.find(([t]) => t === "atendentes")!, config = gravada.config as typeof doWhatsApp;
    expect(gravada).not.toHaveProperty("ligado");
    expect(config.publico).toBe("leads"); expect(config.fluxo.blocos.map((b) => b.id)).toEqual(modelo("story").blocos.map((b) => b.id));
    expect(config.recomecar_horas).toBe(1);
  });
  it("no teste, quem comentou recebe uma mensagem só, e o resto depois de responder", async () => {
    await editar(modelo("seguidores"));
    fireEvent.click(botao("Testar"));
    dizer("Que lindo!"); expect(await screen.findByText(/Este fluxo não começa/)).toBeTruthy();
    dizer("quero");
    expect(await screen.findByText("Resposta pública")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Perfil Não segue" }));
    fireEvent.click(botao("Quero receber"));
    expect(await screen.findByText(/Falta só seguir o nosso perfil/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Perfil Segue" }));
    fireEvent.click(botao("Já estou seguindo"));
    expect(await screen.findByText("O fluxo terminou.")).toBeTruthy();
  });
  it("fluxo excluído por outra pessoa não vira uma tela em branco", async () => {
    abrir(`${LISTA}/x`);
    expect(await screen.findByText("Este fluxo não existe mais")).toBeTruthy();
    expect(within(document.body).getByRole("link", { name: "Ver os fluxos" }).getAttribute("href")).toBe(LISTA);
  });
});
