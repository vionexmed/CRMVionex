import { beforeEach, describe, expect, it, vi } from "vitest";
import { atenderOrcamento } from "../../../supabase/functions/_shared/orcamento/atender";
import { aplicarEscolha, hojeNoBrasil, totaisDoOrcamento } from "../../../supabase/functions/_shared/orcamento/conta";
import { crc16, documentoValido, formatarDocumento, normalizarChave, pixCopiaECola, recebimentoDeSettings } from "../../../supabase/functions/_shared/orcamento/pix";
import { bancoDeMentira, type Linhas } from "./banco-de-mentira";

const TOKEN = "a".repeat(64);
let t: Linhas;
const avisar = vi.fn(async () => {});
const chamar = (metodo: "GET" | "POST", busca = "", corpo?: object, sessao?: string) =>
  atenderOrcamento(new Request(`https://x/orcamento-publico?token=${TOKEN}${busca}`, {
    method: metodo, ...(corpo ? { body: JSON.stringify(corpo) } : {}), headers: { ...(sessao ? { authorization: `Bearer ${sessao}` } : {}), "x-forwarded-for": "200.1.2.3, 10.0.0.1", "user-agent": "Safari" },
  }), bancoDeMentira(t), avisar);
const orc = () => t.orcamentos[0];
const item = (id: string, preco: number, tipo = "incluido", escolhido = true) =>
  ({ id, orcamento_id: "o1", produto_id: id === "base" ? "p1" : null, nome: id, descricao: null as null, unidade: "un", preco_unit: preco, quantidade: 1, desconto: 0, ordem: 0, tipo, escolhido });

beforeEach(() => {
  avisar.mockClear();
  t = {
    orcamentos: [{
      id: "o1", org_id: "org1", owner_id: "u1", created_at: "2026-12-01T12:00:00Z", numero: 7, titulo: "Projeto", status: "enviado", valido_ate: null, desconto: 10, moeda: "BRL",
      contact_id: "c1", deal_id: "d1", token: TOKEN, revisao: 3, pedir_assinatura: false, pagamento: { pix: true, entrada: 50 }, observacoes: "dá para baixar até 3.000", condicoes: "30 dias", mensagem: "Oi!",
    }],
    orcamento_itens: [item("base", 100), item("extra", 50, "opcional", false), item("p1", 10, "alternativa"), item("p2", 20, "alternativa", false)],
    organizations: [{ id: "org1", name: "Loja", settings: { recebimento: { tipo: "email", chave: "PIX@loja.com", nome: "Loja São João Ltda" }, empresa: { cnpj: "1", interno: "segredo" }, chave_interna: "x" } }],
    profiles: [{ id: "u1", org_id: "org1", name: "Ana" }], contacts: [{ id: "c1", first_name: "João", last_name: "Reis", title: null, company_id: "e1", email: "joao@x.com", phone: "119" }], companies: [{ id: "e1", name: "Padaria" }],
    produtos: [{ id: "p1", org_id: "org1", foto_url: "https://x/f.jpg" }], orcamento_eventos: [], activities: [],
  };
});

describe("o que o cliente vê", () => {
  it("nunca devolve o que é interno nem contato de terceiros", async () => {
    const { status, corpo } = await chamar("GET");
    expect(status).toBe(200);
    const tudo = JSON.stringify(corpo);
    for (const s of ["dá para baixar", "joao@x.com", "\"119\"", "segredo", "chave_interna", "org1", "\"u1\"", "\"d1\"", TOKEN, "pix@loja.com"]) expect(tudo).not.toContain(s);
    expect(corpo).toMatchObject({ numero: 7, empresa: "Loja", cliente: "Padaria", contato: "João Reis", primeiro_nome: "João", responsavel: "Ana", subtotal: 110, total: 100, revisao: 3 });
    expect((corpo.itens as { foto: string }[])[0].foto).toBe("https://x/f.jpg");
    expect(corpo.pagamento).toEqual({ entrada: 50, pix: true, link: false });
  });
  it("token malformado é recusado sem consultar, e o inexistente responde igual", async () => {
    const banco = { from: vi.fn(), rpc: vi.fn() };
    expect((await atenderOrcamento(new Request("https://x/?token=abc"), banco)).status).toBe(400);
    expect(banco.from).not.toHaveBeenCalled();
    t.orcamentos = [];
    expect(await chamar("GET")).toEqual({ status: 404, corpo: { error: "Link inválido." } });
  });
  it("conta a visita do cliente, e não a releitura da conversa nem a da equipe, que também não responde por ele", async () => {
    await chamar("GET", "&so=conversa");
    expect((await chamar("GET", "", undefined, "u1")).corpo.equipe).toBe(true);
    expect((await chamar("POST", "", { decisao: "aprovado", nome: "Ana" }, "u1")).status).toBe(403);
    expect(orc()).toMatchObject({ status: "enviado" });
    expect(orc().visualizacoes).toBeUndefined();
    // Quem usa o CRM em OUTRA empresa é cliente como qualquer um.
    t.profiles.push({ id: "u9", org_id: "org2", name: "Zé" });
    expect((await chamar("GET", "", undefined, "u9")).corpo.equipe).toBe(false);
    Object.assign(orc(), { visualizacoes: 0, visto_em: null }); t.orcamento_eventos = []; t.activities = [];
    await chamar("GET"); await chamar("GET");
    expect(orc().visualizacoes).toBe(2);
    expect(t.orcamento_eventos.map((e) => e.tipo)).toEqual(["visto"]);
    expect(t.activities).toHaveLength(1);
    expect(t.activities[0]).toMatchObject({ contact_id: "c1", deal_id: "d1", type: "orcamento", completed_at: expect.any(String) });
  });
  it("sem contato e sem negócio não cria atividade órfã", async () => {
    Object.assign(orc(), { contact_id: null, deal_id: null });
    await chamar("GET");
    expect(t.activities).toHaveLength(0);
  });
});

describe("aprovar", () => {
  const ok = { acao: "decidir", decisao: "aprovado", nome: "João", revisao: 3, escolhidos: ["extra", "p2"] };
  it("grava a escolha, o comprovante e libera o Pix com o valor certo", async () => {
    const { status, corpo } = await chamar("POST", "", ok);
    expect(status).toBe(200);
    expect(corpo).toMatchObject({ status: "aprovado", subtotal: 170, total: 160, decidido_por: "João" });
    expect(t.orcamento_itens.map((i) => i.escolhido)).toEqual([true, true, false, true]);
    expect(orc().resposta).toMatchObject({ nome: "João", ip: "200.1.2.3", navegador: "Safari", total: 160, revisao: 3, codigo: expect.stringMatching(/^([0-9A-F]{4}-){3}[0-9A-F]{4}$/) });
    expect((orc().resposta as { itens: { nome: string }[] }).itens.map((i) => i.nome)).toEqual(["base", "extra", "p2"]);
    const p = corpo.pagamento as { valor: number; copia_e_cola: string };
    expect(p.valor).toBe(80);
    expect(p.copia_e_cola).toContain("540580.00");
    expect(p.copia_e_cola).toContain("5918Loja Sao Joao Ltda");
    expect(JSON.stringify(corpo)).not.toContain("200.1.2.3");
    expect(avisar).toHaveBeenCalledWith("org1", "quote.approved", expect.objectContaining({ total: 160, deal_id: "d1" }));
    expect(t.activities.at(-1)).toMatchObject({ title: "Orçamento #7 aprovado por João", body: expect.stringContaining("Escolheu: extra, p2") });
  });
  it("recusa quando mudou, quando já respondeu, quando venceu, sem nome e sem escolher a opção", async () => {
    expect(await chamar("POST", "", { ...ok, revisao: 2 })).toMatchObject({ status: 409, corpo: { mudou: true, revisao: 3 } });
    expect((await chamar("POST", "", { ...ok, nome: "  " })).status).toBe(400);
    expect((await chamar("POST", "", { ...ok, escolhidos: ["extra"] })).status).toBe(400);
    expect((await chamar("POST", "", { ...ok, escolhidos: ["p1", "p2"] })).status).toBe(400);
    orc().valido_ate = "2020-01-01";
    expect((await chamar("POST", "", ok)).status).toBe(410);
    orc().valido_ate = hojeNoBrasil();
    expect((await chamar("POST", "", ok)).status).toBe(200);
    expect((await chamar("POST", "", { ...ok, decisao: "recusado" })).status).toBe(409);
    expect(orc().status).toBe("aprovado");
  });
  it("a página antiga, sem escolha nem revisão, continua aprovando o que estava marcado", async () => {
    expect((await chamar("POST", "", { decisao: "aprovado", nome: "João" })).corpo).toMatchObject({ status: "aprovado", total: 100 });
  });
  it("com assinatura pedida, exige documento de verdade e traço de verdade, e mostra o documento oculto", async () => {
    orc().pedir_assinatura = true;
    expect((await chamar("POST", "", { ...ok, documento: "111.111.111-11", assinatura: "M1 1L2 2" })).status).toBe(400);
    expect((await chamar("POST", "", { ...ok, documento: "529.982.247-25" })).status).toBe(400);
    expect((await chamar("POST", "", { ...ok, documento: "529.982.247-25", assinatura: "M1 1\"/><script>" })).status).toBe(400);
    const { corpo } = await chamar("POST", "", { ...ok, documento: "52998224725", assinatura: "M1 1L20 30M4 4L5 5" });
    expect(corpo.comprovante).toMatchObject({ documento: "***.982.247-**", assinatura: "M1 1L20 30M4 4L5 5" });
    expect(JSON.stringify(corpo)).not.toContain("529.982");
  });
});

describe("dúvidas, recusa e pagamento", () => {
  it("a dúvida entra na conversa, abre a pendência e vira uma linha só no histórico", async () => {
    expect((await chamar("POST", "", { acao: "perguntar", nome: "João", texto: "" })).status).toBe(400);
    const { corpo } = await chamar("POST", "", { acao: "perguntar", nome: "João", texto: "Tem garantia?" });
    expect(corpo.conversa).toEqual([expect.objectContaining({ autor: "cliente", nome: "João", texto: "Tem garantia?" })]);
    await chamar("POST", "", { acao: "perguntar", nome: "João", texto: "E prazo?" });
    expect(orc().pergunta_em).toBeTruthy();
    expect(t.activities).toHaveLength(1);
    for (let i = 0; i < 18; i++) await chamar("POST", "", { acao: "perguntar", nome: "João", texto: "oi" });
    expect((await chamar("POST", "", { acao: "perguntar", nome: "João", texto: "oi" })).status).toBe(429);
  });
  it("a recusa guarda o motivo e não mexe na escolha", async () => {
    await chamar("POST", "", { decisao: "recusado", nome: "João", motivo: "Caro", revisao: 3 });
    expect(orc()).toMatchObject({ status: "recusado", motivo_recusa: "Caro" });
    expect(avisar).toHaveBeenCalledWith("org1", "quote.rejected", expect.objectContaining({ reason: "Caro" }));
  });
  it("“já paguei” só depois de aprovar, e avisa uma vez só", async () => {
    expect((await chamar("POST", "", { acao: "pagou" })).status).toBe(409);
    await chamar("POST", "", { decisao: "aprovado", nome: "João" });
    await chamar("POST", "", { acao: "pagou" }); const { corpo } = await chamar("POST", "", { acao: "pagou" });
    expect(corpo.pagamento).toMatchObject({ avisado: true });
    expect(t.orcamento_eventos.filter((e) => e.tipo === "pagamento")).toHaveLength(1);
  });
  it("link de pagamento que não é https não chega ao cliente, e Pix sem chave cadastrada some", async () => {
    orc().pagamento = { link: "javascript:alert(1)", pix: true };
    t.organizations[0].settings = {};
    expect((await chamar("GET")).corpo.pagamento).toBeNull();
  });
});

describe("a conta e o Pix", () => {
  it("só o escolhido entra na soma, e item antigo conta como escolhido", () => {
    const i = { quantidade: 1, desconto: 0 };
    expect(totaisDoOrcamento([{ ...i, preco_unit: 100 }, { ...i, preco_unit: 50, escolhido: false }], 30)).toEqual({ subtotal: 100, desconto: 30, total: 70 });
    expect(totaisDoOrcamento([{ ...i, preco_unit: 0.1 }, { ...i, preco_unit: 0.2 }]).total).toBe(0.3);
  });
  it("o cliente não desmarca o que é incluído nem marca o que não existe", () => {
    const r = aplicarEscolha([{ id: "a", tipo: "incluido" }, { id: "b", tipo: "opcional" }], ["zzz"]);
    expect(r?.map((i) => i.escolhido)).toEqual([true, false]);
  });
  it("o código bate com o exemplo do manual do Banco Central", () => {
    expect(crc16("00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304")).toBe("1D3D");
    const c = pixCopiaECola({ chave: "a@b.com", nome: "Fulano", valor: 1234.5, identificador: "ORC 7" });
    expect(c).toContain("54071234.50"); expect(c).toContain("62080504ORC7");
    expect(c.slice(-4)).toBe(crc16(c.slice(0, -4)));
  });
  it("a chave precisa fechar com o tipo escolhido", () => {
    expect(normalizarChave("telefone", "(11) 98888-7777")).toBe("+5511988887777");
    expect(normalizarChave("telefone", "+55 11 98888-7777")).toBe("+5511988887777");
    expect(normalizarChave("cpf_cnpj", "529.982.247-25")).toBe("52998224725");
    expect(normalizarChave("cpf_cnpj", "11.222.333/0001-81")).toBe("11222333000181");
    expect(normalizarChave("cpf_cnpj", "123")).toBeNull();
    expect(normalizarChave("aleatoria", "123E4567-e12b-12d1-a456-426655440000")).toBe("123e4567-e12b-12d1-a456-426655440000");
    expect(normalizarChave("email", "sem-arroba")).toBeNull();
    expect(recebimentoDeSettings({ recebimento: { tipo: "email", chave: "a@b.com" } })).toBeNull();
    expect(documentoValido("00000000000")).toBe(false);
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("529982")).toBe("529.982");
  });
});
