import { novaParte, novoBloco, type Bloco } from "@/lib/atendente";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { enviarTexto, enviarOpcoes, enviarArquivo, conversar } = vi.hoisted(() => ({ enviarTexto: vi.fn(), enviarOpcoes: vi.fn(), enviarArquivo: vi.fn(), conversar: vi.fn() }));
vi.mock("../../../supabase/functions/_shared/whatsapp/index.ts", () => ({
  LIMITE_ATINGIDO: "limite", origemDa: () => "origem", reservarEnvio: async () => true, resolverProvedor: () => ({ enviarTexto, enviarOpcoes, enviarArquivo }),
  conexaoParaEnviar: async () => ({ id: "cx", display_phone_number: "551130" }), carregarCredencial: async () => ({ ok: true, cred: { provider: "evolution" } }),
}));
vi.mock("../../../supabase/functions/_shared/atendente/ia.ts", () => ({ conversarComIa: conversar, escolherCaminho: vi.fn(), motivoDaIa: (e: Error) => e.message }));
type Linha = Record<string, unknown>;
/** Caminho em variável: o arquivo é do Deno (`npm:`), e o `tsc` do navegador não pode segui-lo. */
const arquivo = "../../../supabase/functions/_shared/atendente/atender";
const { atender, cobrar } = await import(/* @vite-ignore */ arquivo) as Record<"atender" | "cobrar", (db: unknown, p: Linha) => Promise<void>>;

const agora = new Date("2026-12-23T13:00:00Z");
const ha = (min: number) => new Date(agora.getTime() - min * 60_000).toISOString();
const msg = (id: string, extra: Linha = {}): Linha => ({ id, direction: "inbound", body: "Quanto custa?", status: "delivered", created_at: ha(0), automatica: null, ...extra });

const fluxo = (blocos: Bloco[], ...setas: string[]) => ({ blocos: [novoBloco("inicio", "inicio"), ...blocos], ligacoes: setas.map((x) => { const [de, saida, para] = x.split(" "); return { de, saida, para }; }) });
const PADRAO = { fluxo: fluxo([novoBloco("mensagem", "m", { texto: "Bem-vindo!" }), novoBloco("acao", "t", { valor: "Novo" }), novoBloco("pergunta", "p", { texto: "O que procura?", espera: 60 }), novoBloco("mensagem", "l", { texto: "Ainda aí?" })],
  "inicio seguir m", "m seguir t", "t seguir p", "p sem_resposta l") };

function banco(p: { mensagens: Linha[]; ligado?: boolean; config?: object; estado?: Linha | null; chave?: string | null }) {
  const linha = { telefone: "5511", pausado_ate: null as string | null, liberado_em: null as string | null, bloco: null as string | null, erros: 0, dados: {}, terminou_em: null as string | null, ...p.estado };
  const rpc = vi.fn(async (nome: string, _a?: Linha) => ({ data: nome === "reservar_atendimento" || nome === "conversa_do_atendente" ? (p.estado === null ? [] : [linha]) : null, error: null as null }));
  const gravadas: Linha[] = [], estados: Linha[] = [];
  const linhas: Record<string, () => unknown> = {
    atendentes: () => ({ ligado: p.ligado ?? true, config: p.config ?? PADRAO }), contacts: () => ({ first_name: "Ana", lifecycle_stage: "lead" }), organizations: () => ({ name: "Loja" }),
    atendente_secrets: () => (p.chave ? { anthropic_key: p.chave } : null), telefonia_secrets: () => null,
    whatsapp_messages: () => [...p.mensagens].reverse(),
  };
  const from = (t: string) => {
    const r = () => ({ data: linhas[t]?.() ?? null, error: null as null });
    const q: Linha = { then: (ok: (v: unknown) => unknown) => Promise.resolve(r()).then(ok), maybeSingle: async () => r(), throwOnError: async () => r(),
      upsert: (l: Linha) => { gravadas.push(l); return q; }, update: (l: Linha) => { estados.push(l); return q; } };
    for (const k of ["select", "eq", "or", "order", "limit"]) q[k] = () => q;
    return q;
  };
  const storage = { from: () => ({ createSignedUrl: async (c: string) => ({ data: { signedUrl: `https://x/${c}` }, error: null as null }) }) };
  return { db: { from, rpc, storage }, rpc, gravadas, estados };
}
const rodar = async (b: ReturnType<typeof banco>) => {
  const fim = atender(b.db, { orgId: "a", mensagemId: "m1", telefone: "5511", contactId: "c" });
  await vi.advanceTimersByTimeAsync(7_000);
  await fim;
};
const chamou = (b: ReturnType<typeof banco>, nome: string) => b.rpc.mock.calls.filter((c) => c[0] === nome);

describe("responder no WhatsApp", () => {
  beforeEach(() => { vi.useFakeTimers({ now: agora }); vi.spyOn(console, "error").mockImplementation(() => {}); enviarTexto.mockReset().mockResolvedValue({ ok: true, idMensagem: "w", bruto: {} }); conversar.mockReset(); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("desligado, não faz nada", async () => { const b = banco({ ligado: false, mensagens: [msg("m1")] }); await rodar(b); expect(b.rpc).not.toHaveBeenCalled(); });
  it("manda os blocos em ordem, marca como automáticos e guarda onde a conversa parou", async () => {
    const b = banco({ mensagens: [msg("m1")] });
    await rodar(b);
    expect(b.gravadas.map((m) => [m.body, m.automatica, m.user_id, m.status])).toEqual([["Bem-vindo!", "mensagem", null, "sent"], ["O que procura?", "pergunta", null, "sent"]]);
    expect(chamou(b, "acao_do_atendente")).toEqual([["acao_do_atendente", { _org: "a", _contato: "c", _tipo: "tag", _valor: "Novo" }]]);
    expect(b.estados[0]).toMatchObject({ bloco: "p", numero: "5511", contact_id: "c", prazo_em: new Date(agora.getTime() + 6_000 + 3_600_000).toISOString() });
  });
  it("avisa o banco do texto ANTES de cada envio: é assim que o eco é reconhecido", async () => {
    const b = banco({ mensagens: [msg("m1")] });
    await rodar(b);
    const avisos = b.rpc.mock.calls.flatMap((c, i) => (c[0] === "anotar_envio_do_atendente" ? [b.rpc.mock.invocationCallOrder[i]] : []));
    expect(avisos).toHaveLength(2);
    avisos.forEach((ordem, i) => expect(ordem).toBeLessThan(enviarTexto.mock.invocationCallOrder[i]));
    expect(avisos[1]).toBeGreaterThan(enviarTexto.mock.invocationCallOrder[0]);
  });
  it.each([
    ["chegou outra mensagem depois", { mensagens: [msg("m1", { created_at: ha(1) }), msg("m2")] }],
    ["outra execução já reservou", { mensagens: [msg("m1")], estado: null }],
    ["a equipe falou há pouco", { mensagens: [msg("e", { direction: "outbound", created_at: ha(30) }), msg("m1")] }],
    ["alguém assumiu", { mensagens: [msg("m1")], estado: { pausado_ate: ha(-60) } }],
  ])("cala quando %s", async (_n, p) => { const b = banco(p); await rodar(b); expect(enviarTexto).not.toHaveBeenCalled(); });

  const comIa = { config: { fluxo: fluxo([novoBloco("ia", "i"), novoBloco("equipe", "e")], "inicio seguir i", "i nao_sabe e") }, chave: "sk" };
  it("IA que passa a conversa manda o resumo para a equipe, sem repetir o aviso", async () => {
    conversar.mockResolvedValue({ resposta: "Já chamo alguém.", saida: "nao_sabe", resumo: "Quer preço" });
    const b = banco({ ...comIa, mensagens: [msg("m1")] });
    await rodar(b);
    expect(b.gravadas.map((m) => [m.body, m.automatica])).toEqual([["Já chamo alguém.", "equipe"]]);
    expect(chamou(b, "passar_para_equipe")[0][1]?._resumo).toContain("Quer preço");
  });
  it("IA fora do ar: a pessoa é avisada, a equipe assume e o motivo fica anotado", async () => {
    conversar.mockRejectedValue(new Error("Sem crédito"));
    const b = banco({ ...comIa, mensagens: [msg("m1")] });
    await rodar(b);
    expect(enviarTexto).toHaveBeenCalledTimes(1);
    expect(chamou(b, "passar_para_equipe")).toHaveLength(1);
    expect(b.rpc).toHaveBeenCalledWith("anotar_atendente", { _org: "a", _erro: "Sem crédito" });
  });
  it("alguém escreveu enquanto a IA pensava: a resposta velha não sai", async () => {
    const mensagens = [msg("m1", { created_at: ha(1) })];
    conversar.mockImplementation(async () => { mensagens.push(msg("m2")); return { resposta: "x", saida: null, resumo: "" }; });
    const b = banco({ ...comIa, mensagens });
    await rodar(b);
    expect(enviarTexto).not.toHaveBeenCalled(); expect(b.estados).toEqual([]);
  });
  it("WhatsApp recusou: para ali, fica como falha e quem administra vê", async () => {
    enviarTexto.mockResolvedValue({ ok: false, erro: "Número inválido", idMensagem: null, bruto: {} });
    const b = banco({ mensagens: [msg("m1")] });
    await rodar(b);
    expect(b.gravadas).toHaveLength(1); expect(b.gravadas[0]).toMatchObject({ status: "failed", error_message: "Número inválido" });
    expect(b.rpc).toHaveBeenCalledWith("anotar_atendente", { _org: "a", _erro: "Número inválido" });
  });

  describe("arquivos e botões", () => {
    const com = (caminho: string) => ({ fluxo: fluxo([novoBloco("mensagem", "m", { partes: [novaParte("imagem", "i", { caminho, nome: "a.png" })] }), novoBloco("pergunta", "p", { texto: "Quer?", opcoes: true, caminhos: [{ id: "s", nome: "Sim", quando: "" }] })], "inicio seguir m", "m seguir p") });
    beforeEach(() => { for (const f of [enviarOpcoes, enviarArquivo]) f.mockReset().mockResolvedValue({ ok: true, idMensagem: "w", bruto: {} }); });
    it("manda o arquivo por um endereço que vence, e a pergunta como botões", async () => {
      const b = banco({ mensagens: [msg("m1")], config: com("a/1.png") });
      await rodar(b);
      expect(enviarArquivo.mock.calls[0][2]).toEqual({ tipo: "imagem", url: "https://x/a/1.png", legenda: "", nome: "a.png" });
      expect(enviarOpcoes.mock.calls[0][2]).toEqual({ texto: "Quer?", nomes: ["Sim"], numerado: "Quer?\n\n1. Sim" });
      expect(b.gravadas.map((m) => [m.body, m.message_type])).toEqual([["[image]", "image"], ["Quer?\n\n1. Sim", "text"]]);
    });
    it.each(["outra/1.png", "a/../outra/1.png"])("arquivo de outra empresa (%s) nunca sai", async (caminho) => {
      const b = banco({ mensagens: [msg("m1")], config: com(caminho) });
      await rodar(b);
      expect(enviarArquivo).not.toHaveBeenCalled();
      expect(b.rpc).toHaveBeenCalledWith("anotar_atendente", { _org: "a", _erro: "Um arquivo do fluxo não é desta empresa." });
    });
  });

  describe("prazo de “Não respondeu”", () => {
    const pergunta = msg("q", { direction: "outbound", automatica: "pergunta", body: "O que procura?", created_at: ha(60) });
    const p = { orgId: "a", telefone: "5511", contactId: "c" };
    it("cobra uma vez e não marca outro prazo", async () => {
      const b = banco({ mensagens: [msg("x", { created_at: ha(61) }), pergunta], estado: { bloco: "p" } });
      await cobrar(b.db, p);
      expect(b.gravadas.map((m) => m.body)).toEqual(["Ainda aí?"]); expect(b.estados[0]).toMatchObject({ bloco: "p", prazo_em: null });
    });
    it("a pessoa respondeu no último segundo: quem responde é a mensagem dela", async () => {
      const b = banco({ mensagens: [pergunta, msg("m1")], estado: { bloco: "p" } });
      await cobrar(b.db, p);
      expect(enviarTexto).not.toHaveBeenCalled(); expect(b.estados).toEqual([]);
    });
  });
});
