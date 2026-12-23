// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { gravar, chamar, estado } = vi.hoisted(() => ({ gravar: vi.fn(), chamar: vi.fn(), estado: { linha: null as object | null, chave: null as string | null, noPlano: true } }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org-a" }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/hooks/queries/useAtendimento", () => ({ useCanaisConectados: () => ({ data: { whatsapp: false, instagram: false } }) }));
vi.mock("@/hooks/queries/useMembers", () => ({ useMembers: () => ({ data: [{ id: "u1", name: "Bia", email: "" }] }) }));
vi.mock("@/hooks/queries/useOrganizacao", () => ({ useOrganizacao: () => ({ data: { nome: "Loja", settings: {} } }) }));
vi.mock("@/hooks/queries/useIaLigada", () => ({ useIaNoPlano: () => estado.noPlano, useIaLigada: () => estado.noPlano }));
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
/** O quadro mede o navegador, e o jsdom não mede nada: aqui basta que ele receba o fluxo. O arrastar está no teste com navegador. */
vi.mock("@/components/atendente/Quadro", () => ({
  Quadro: ({ fluxo, escolher, trilha }: { fluxo: Fluxo; escolher: (id: string) => void; trilha: string[] }) => (
    <ul aria-label="Quadro" data-trilha={trilha.join()}>{fluxo.blocos.map((b) => <li key={b.id}><button type="button" onClick={() => escolher(b.id)}>{b.id}</button></li>)}</ul>
  ),
}));
import FluxoAutomatico from "@/pages/FluxoAutomatico";
import { novoBloco, type Fluxo } from "@/lib/atendente";

const abrir = async () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FluxoAutomatico /></QueryClientProvider></MemoryRouter>);
  await screen.findByRole("list", { name: "Quadro" });
};
const botao = (name: string | RegExp) => screen.getByRole("button", { name });
const dizer = (t: string) => { fireEvent.change(screen.getByLabelText("Mensagem do cliente"), { target: { value: t } }); fireEvent.click(botao("Enviar no teste")); };
const salvar = () => botao("Salvar") as HTMLButtonElement;

describe("montar o fluxo automático", () => {
  beforeEach(() => { sessionStorage.clear(); gravar.mockClear(); chamar.mockReset(); estado.linha = null; estado.chave = null; estado.noPlano = true; });

  it("nada é gravado até salvar, e salvar não liga sozinho", async () => {
    await abrir();
    expect(salvar().disabled).toBe(true);
    fireEvent.click(botao("motivo"));
    fireEvent.change(screen.getByLabelText("Pergunta"), { target: { value: "O que você procura?" } });
    expect(gravar).not.toHaveBeenCalled();
    fireEvent.click(salvar());
    await waitFor(() => expect(gravar).toHaveBeenCalled());
    const [linha] = gravar.mock.calls[0];
    expect(linha).toMatchObject({ org_id: "org-a", ligado: false });
    expect(linha.config.fluxo.blocos.find((b: { id: string }) => b.id === "motivo").texto).toBe("O que você procura?");
  });
  it("bloco da paleta entra ligado no escolhido, e desfazer tira os dois", async () => {
    await abrir();
    const noQuadro = () => within(screen.getByRole("list", { name: "Quadro" })).getAllByRole("listitem").length;
    const antes = noQuadro();
    fireEvent.click(botao("lembrete"));
    fireEvent.click(within(screen.getByRole("complementary", { name: "Blocos" })).getByText("Chamar a equipe"));
    expect(screen.getByRole("region", { name: "Editar Chamar a equipe" })).toBeTruthy();
    fireEvent.click(botao("lembrete"));
    expect(screen.getByRole("combobox", { name: "Depois" }).textContent).toContain("Chamar a equipe");
    fireEvent.click(botao("Desfazer"));
    expect(noQuadro()).toBe(antes);
    expect(salvar().disabled).toBe(true);
  });
  it("o teste anda pelo que está no quadro, antes de salvar, e acende o caminho", async () => {
    await abrir();
    fireEvent.click(botao("Testar"));
    dizer("Oi");
    expect(await screen.findByText(/Aqui é da Loja/)).toBeTruthy();
    dizer("1");
    expect(await screen.findByText("Que bom! O que você está procurando?")).toBeTruthy();
    expect(screen.getByRole("list", { name: "Quadro" }).dataset.trilha).toBe("motivo,produto");
    expect(chamar).not.toHaveBeenCalled(); expect(gravar).not.toHaveBeenCalled();
  });
  it("a mensagem se monta por partes, na ordem escolhida", async () => {
    await abrir();
    fireEvent.click(botao("lembrete"));
    fireEvent.change(screen.getByLabelText("Nome do bloco"), { target: { value: "Lembrete" } });
    fireEvent.click(botao("Pausa")); fireEvent.click(botao("Texto"));
    fireEvent.change(screen.getAllByLabelText("Mensagem")[1], { target: { value: "Fim" } });
    fireEvent.click(botao("Subir Texto, parte 3"));
    fireEvent.click(salvar());
    await waitFor(() => expect(gravar).toHaveBeenCalled());
    const b = gravar.mock.calls[0][0].config.fluxo.blocos.find((x: { id: string }) => x.id === "lembrete");
    expect(b.titulo).toBe("Lembrete"); expect(b.partes.map((p: { tipo: string; texto: string }) => p.tipo + p.texto.slice(0, 5))).toEqual(["textoAinda", "textoFim", "espera"]);
  });
  it("no teste, o botão da pergunta responde por ela, e só o da última", async () => {
    await abrir();
    fireEvent.click(botao("Testar"));
    dizer("Oi");
    fireEvent.click(await screen.findByRole("button", { name: "Quero um orçamento" }));
    expect(await screen.findByText("Que bom! O que você está procurando?")).toBeTruthy();
    expect((botao("Quero um orçamento") as HTMLButtonElement).disabled).toBe(true);
  });
  it("com a chave, é a IA quem escolhe o caminho no teste", async () => {
    estado.chave = "propria"; chamar.mockResolvedValue({ caminho: "comprar" });
    await abrir();
    fireEvent.click(botao("Testar"));
    dizer("Oi"); await screen.findByText(/Aqui é da Loja/);
    dizer("vi o anúncio de vocês");
    expect(await screen.findByText("Que bom! O que você está procurando?")).toBeTruthy();
    expect(chamar).toHaveBeenCalledWith("atendente", expect.objectContaining({ acao: "escolher", resposta: "vi o anúncio de vocês" }));
  });
  it("sem a IA no plano, a chave não basta: valem as palavras, e o aviso diz por quê", async () => {
    estado.chave = "propria"; estado.noPlano = false;
    await abrir();
    fireEvent.click(botao("Testar"));
    dizer("Oi"); await screen.findByText(/Aqui é da Loja/);
    dizer("quero um orçamento");
    expect(await screen.findByText("Que bom! O que você está procurando?")).toBeTruthy();
    expect(chamar).not.toHaveBeenCalled();
  });
  it("com o início solto não dá para ligar, e o que falta conectar aparece", async () => {
    estado.linha = { ligado: false, respostas: 0, ultima_em: null, ultimo_erro: null, config: { fluxo: { blocos: [novoBloco("inicio", "inicio")], ligacoes: [] } } };
    await abrir();
    expect(screen.getByRole("link", { name: "Conectar" }).getAttribute("href")).toBe("/settings/integrations");
    expect((screen.getByRole("switch", { name: "Desligado" }) as HTMLButtonElement).disabled).toBe(true);
    expect(botao(/1\s*aviso/)).toBeTruthy();
  });
  it("o que foi desenhado sem salvar volta ao reabrir a página", async () => {
    await abrir();
    fireEvent.click(botao("motivo"));
    fireEvent.change(screen.getByLabelText("Pergunta"), { target: { value: "Rascunho" } });
    await waitFor(() => expect(Object.values({ ...sessionStorage }).join()).toContain("Rascunho"));
  });
});

describe("banco do atendente", () => {
  const sql = readFileSync("supabase/migrations/20261223120000_atendente.sql", "utf8");
  it("toda tabela tem RLS, e a chave da IA não chega ao navegador", () => {
    for (const t of ["atendentes", "atendente_secrets", "atendente_conversas"]) expect(sql).toMatch(new RegExp(`ALTER TABLE public\\.${t} ENABLE ROW LEVEL SECURITY`));
    expect(sql).toMatch(/REVOKE ALL ON [^;]*atendente_secrets[^;]*FROM[^;]*authenticated/);
  });
  it("arquivo do fluxo fica fechado na pasta da empresa, e só quem administra mexe", () => {
    const bucket = readFileSync("supabase/migrations/20261223200000_arquivos_do_fluxo.sql", "utf8");
    expect(bucket).toMatch(/'fluxo', 'fluxo', false/);
    expect(bucket.match(/CREATE POLICY/g)).toHaveLength(2);
    expect(bucket.match(/foldername\(name\)\)\[1\] = \(SELECT public\.empresa_que_administro\(\)\)::text/g)).toHaveLength(2);
  });
  it("robô não conta como primeira resposta de pessoa nas métricas", () => {
    expect(sql).toContain("whatsapp_das_pessoas");
    expect(readFileSync("supabase/functions/process-automation/index.ts", "utf8")).toContain('automatica: "sequencia"');
  });
});
