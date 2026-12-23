import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { enviarTexto, perguntar } = vi.hoisted(() => ({ enviarTexto: vi.fn(), perguntar: vi.fn() }));
vi.mock("../../../supabase/functions/_shared/whatsapp/index.ts", () => ({
  LIMITE_ATINGIDO: "limite", origemDa: () => "origem", reservarEnvio: async () => true, resolverProvedor: () => ({ enviarTexto }),
  conexaoParaEnviar: async () => ({ id: "cx", display_phone_number: "551130" }), carregarCredencial: async () => ({ ok: true, cred: { provider: "evolution" } }),
}));
vi.mock("../../../supabase/functions/_shared/atendente/ia.ts", () => ({ perguntarParaIa: perguntar, motivoDaIa: (e: Error) => e.message }));
type Linha = Record<string, unknown>;
/** Caminho em variável: o arquivo é do Deno (`npm:`), e o `tsc` do navegador não pode segui-lo. */
const arquivo = "../../../supabase/functions/_shared/atendente/atender";
const { atender } = await import(/* @vite-ignore */ arquivo) as { atender: (db: unknown, p: Linha) => Promise<void> };

const agora = new Date("2026-12-23T13:00:00Z");
const ha = (min: number) => new Date(agora.getTime() - min * 60_000).toISOString();
const msg = (id: string, extra: Linha = {}): Linha => ({ id, direction: "inbound", body: "Quanto custa?", status: "delivered", created_at: ha(0), automatica: null, ...extra });

function banco(p: { mensagens: Linha[]; ligado?: boolean; config?: object; estado?: Linha | null; chave?: string | null }) {
  const rpc = vi.fn(async (nome: string, _a?: Linha) => ({ data: nome === "reservar_atendimento" ? (p.estado === null ? [] : [{ telefone: "5511", pausado_ate: null, liberado_em: null, menu_em: null, erros_de_menu: 0, avisado_em: null, ...p.estado }]) : null, error: null as null }));
  const gravadas: Linha[] = [];
  const linhas: Record<string, () => unknown> = {
    atendentes: () => ({ ligado: p.ligado ?? true, config: p.config ?? {} }), contacts: () => ({ first_name: "Ana", lifecycle_stage: "lead" }), organizations: () => ({ name: "Loja" }),
    atendente_secrets: () => (p.chave ? { anthropic_key: p.chave } : null), telefonia_secrets: () => null,
    whatsapp_messages: () => [...p.mensagens].reverse(),
  };
  const from = (t: string) => {
    const r = () => ({ data: linhas[t]?.() ?? null, error: null as null });
    const q: Linha = { then: (ok: (v: unknown) => unknown) => Promise.resolve(r()).then(ok), maybeSingle: async () => r(), throwOnError: async () => r(), upsert: (l: Linha) => { gravadas.push(l); return q; } };
    for (const k of ["select", "eq", "or", "order", "limit", "update"]) q[k] = () => q;
    return q;
  };
  return { db: { from, rpc }, rpc, gravadas };
}
const rodar = async (b: ReturnType<typeof banco>) => {
  const fim = atender(b.db, { orgId: "a", mensagemId: "m1", telefone: "5511", contactId: "c" });
  await vi.advanceTimersByTimeAsync(7_000);
  await fim;
};
const chamou = (b: ReturnType<typeof banco>, nome: string) => b.rpc.mock.calls.filter((c) => c[0] === nome);

describe("responder no WhatsApp", () => {
  beforeEach(() => { vi.useFakeTimers({ now: agora }); vi.spyOn(console, "error").mockImplementation(() => {}); enviarTexto.mockReset().mockResolvedValue({ ok: true, idMensagem: "w", bruto: {} }); perguntar.mockReset(); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("desligado, não faz nada", async () => { const b = banco({ ligado: false, mensagens: [msg("m1")] }); await rodar(b); expect(b.rpc).not.toHaveBeenCalled(); });
  it("manda uma vez, marca como automática e avisa o banco ANTES de enviar", async () => {
    const b = banco({ mensagens: [msg("m1")] });
    await rodar(b);
    expect(enviarTexto).toHaveBeenCalledTimes(1);
    expect(b.gravadas[0]).toMatchObject({ org_id: "a", automatica: "boas_vindas", user_id: null, status: "sent" });
    const ordem = b.rpc.mock.invocationCallOrder[b.rpc.mock.calls.findIndex((c) => c[0] === "anotar_envio_do_atendente")];
    expect(ordem).toBeLessThan(enviarTexto.mock.invocationCallOrder[0]);
  });
  it.each([
    ["chegou outra mensagem depois", { mensagens: [msg("m1", { created_at: ha(1) }), msg("m2")] }],
    ["outra execução já reservou", { mensagens: [msg("m1")], estado: null }],
    ["a equipe falou há pouco", { mensagens: [msg("e", { direction: "outbound", created_at: ha(30) }), msg("m1")] }],
    ["alguém assumiu", { mensagens: [msg("m1")], estado: { pausado_ate: ha(-60) } }],
  ])("cala quando %s", async (_n, p) => { const b = banco(p); await rodar(b); expect(enviarTexto).not.toHaveBeenCalled(); });

  const comIa = { config: { boas_vindas: { ligado: false }, ia: { ligado: true } }, chave: "sk" };
  it("IA que passa a conversa manda o resumo para a equipe", async () => {
    perguntar.mockResolvedValue({ resposta: "Já chamo alguém.", passar: true, resumo: "Quer preço" });
    const b = banco({ ...comIa, mensagens: [msg("m1")] });
    await rodar(b);
    expect(b.gravadas[0]).toMatchObject({ body: "Já chamo alguém.", automatica: "equipe" });
    expect(chamou(b, "passar_para_equipe")[0][1]?._resumo).toContain("Quer preço");
  });
  it("IA fora do ar: a pessoa é avisada, a equipe assume e o motivo fica anotado", async () => {
    perguntar.mockRejectedValue(new Error("Sem crédito"));
    const b = banco({ ...comIa, mensagens: [msg("m1")] });
    await rodar(b);
    expect(enviarTexto).toHaveBeenCalledTimes(1);
    expect(chamou(b, "passar_para_equipe")).toHaveLength(1);
    expect(b.rpc).toHaveBeenCalledWith("anotar_atendente", { _org: "a", _erro: "Sem crédito" });
  });
  it("alguém escreveu enquanto a IA pensava: a resposta velha não sai", async () => {
    const mensagens = [msg("m1", { created_at: ha(1) })];
    perguntar.mockImplementation(async () => { mensagens.push(msg("m2")); return { resposta: "x", passar: false, resumo: "" }; });
    await rodar(banco({ ...comIa, mensagens }));
    expect(enviarTexto).not.toHaveBeenCalled();
  });
  it("WhatsApp recusou: fica como falha e quem administra vê", async () => {
    enviarTexto.mockResolvedValue({ ok: false, erro: "Número inválido", idMensagem: null, bruto: {} });
    const b = banco({ mensagens: [msg("m1")] });
    await rodar(b);
    expect(b.gravadas[0]).toMatchObject({ status: "failed", error_message: "Número inválido" });
    expect(b.rpc).toHaveBeenCalledWith("anotar_atendente", { _org: "a", _erro: "Número inválido" });
  });
});
