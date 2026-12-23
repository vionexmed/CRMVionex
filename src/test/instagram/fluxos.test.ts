/** Os fluxos do Instagram no servidor, com o banco e a Meta de mentira. O que se confere é o que chega à pessoa. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { montar, novaParte, novoBloco, novoGatilho, type Bloco, type Gatilho } from "@/lib/atendente";

vi.mock("../../../supabase/functions/_shared/whatsapp/index.ts", () => ({}));
vi.mock("../../../supabase/functions/_shared/atendente/ia.ts", () => ({ conversarComIa: vi.fn(), escolherCaminho: vi.fn(), motivoDaIa: (e: Error) => e.message }));
type Linha = Record<string, unknown>;
type Conta = { orgId: string; conexaoId: string; igUserId: string; accessToken: string };
/** Caminho em variável: o arquivo é do Deno, e o `tsc` do navegador não pode segui-lo. */
const arquivo = "../../../supabase/functions/_shared/instagram/atender";
const { atenderComentario, atenderDirect, cobrarNoInstagram } = await import(/* @vite-ignore */ arquivo) as Record<string, (db: unknown, conta: Conta, p: Linha) => Promise<void>>;

const conta: Conta = { orgId: "org", conexaoId: "cx", igUserId: "loja", accessToken: "segredo" };
const agora = new Date("2026-12-25T13:00:00Z");
const ha = (min: number) => new Date(agora.getTime() - min * 60_000).toISOString();

/** O bastante do Postgres: linhas em memória, filtros de igualdade e a trava de "uma vez por publicação". */
function banco(p: { fluxos: { id: string; fluxo: unknown; ligado?: boolean; ultimo_erro?: string | null }[]; estado?: Linha; mensagens?: Linha[]; contatos?: Linha[]; cota?: boolean }) {
  const t: Record<string, Linha[]> = {
    instagram_fluxos: p.fluxos.map((f): Linha => ({ org_id: "org", ligado: true, ultimo_erro: null, ...f })), instagram_disparos: [], instagram_messages: p.mensagens ?? [],
    contacts: p.contatos ?? [], organizations: [{ id: "org", name: "Loja" }], atendente_conversas: p.estado ? [{ org_id: "org", telefone: "ig:ana", erros: 0, dados: {}, terminou_em: null, pausado_ate: null, liberado_em: null, bloco: null, ...p.estado }] : [],
  };
  let n = 0;
  const acoes: Linha[] = [];
  const rpc = vi.fn(async (nome: string, a: Linha = {}) => {
    const conversa = () => t.atendente_conversas.find((c) => c.telefone === a._telefone);
    if (nome === "reserve_instagram_send") return { data: p.cota ?? true, error: null as null };
    if (nome === "acao_do_atendente") acoes.push({ [String(a._tipo)]: a._valor });
    if (nome === "conversa_do_atendente") return { data: conversa() ? [{ ...conversa() }] : [], error: null as null };
    if (nome === "reservar_atendimento") {
      if (!conversa()) t.atendente_conversas.push({ org_id: "org", telefone: a._telefone, erros: 0, dados: {}, terminou_em: null, pausado_ate: null, liberado_em: null, bloco: null });
      return { data: [{ ...conversa() }], error: null as null };
    }
    return { data: null as null, error: null as null };
  });
  const from = (nome: string) => {
    const linhas = (t[nome] ??= []);
    const filtros: ((l: Linha) => boolean)[] = [];
    let fazer = () => ({ data: linhas.filter((l) => filtros.every((f) => f(l))) as unknown, error: null as { code: string } | null }), desc = false;
    const gravar = (l: Linha) => { const nova = { id: `${nome}-${++n}`, created_at: new Date().toISOString(), ...l }; linhas.push(nova); return { data: [nova], error: null as null }; };
    const q: Linha = {
      select: () => q, limit: () => q, or: () => q, order: (_c: string, o: { ascending: boolean }) => { desc = !o.ascending; return q; },
      eq: (k: string, v: unknown) => { filtros.push((l) => l[k] === v || l[k] === undefined); return q; }, is: (k: string, v: unknown) => { filtros.push((l) => (l[k] ?? null) === v); return q; }, lt: () => q,
      insert: (l: Linha) => {
        const repetido = nome === "instagram_disparos" && linhas.some((x) => x.evento_id === l.evento_id || (l.publicacao && !x.erro && x.fluxo_id === l.fluxo_id && x.publicacao === l.publicacao && x.igsid === l.igsid));
        const r = repetido ? { data: null as null, error: { code: "23505" } } : gravar(l); fazer = () => r; return q;
      },
      upsert: (l: Linha) => { const r = gravar(l); fazer = () => r; return q; },
      update: (l: Linha) => { fazer = () => { linhas.filter((x) => filtros.every((f) => f(x))).forEach((x) => Object.assign(x, l)); return { data: null as null, error: null as null }; }; return q; },
      delete: () => { fazer = () => { t[nome] = linhas.filter((x) => !filtros.every((f) => f(x))); return { data: null as null, error: null as null }; }; return q; },
      then: (ok: (v: unknown) => unknown) => { const r = fazer(); return Promise.resolve({ ...r, data: desc && Array.isArray(r.data) ? [...r.data].reverse() : r.data }).then(ok); },
      throwOnError: async () => fazer(),
    };
    q.maybeSingle = q.single = async () => { const r = fazer(); return { ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data }; };
    return q;
  };
  return { db: { from, rpc, storage: { from: () => ({ createSignedUrl: async (c: string) => ({ data: { signedUrl: `https://x/${c}` }, error: null as null }) }) } }, t, acoes, rpc };
}

const meta = vi.fn();
let recusar: (corpo: Linha, url: string) => string | null = () => null;
type Pedido = { recipient?: Linha; message?: { text?: string; quick_replies?: { title: string }[]; attachment?: { type: string; payload: Linha } } | string };
const pedidos = () => meta.mock.calls.filter((c) => c[1]?.body).map((c) => ({ url: String(c[0]).split("v23.0/")[1], corpo: JSON.parse(c[1].body) as Pedido }));
const diretas = () => pedidos().filter((p) => p.url === "loja/messages").map((p) => p.corpo);
const textoDo = (p: Pedido) => (typeof p.message === "object" ? p.message.text : p.message);

const comGatilho = (g: Gatilho, blocos: Bloco[], setas: string, id = "f1") => ({ id, fluxo: montar(blocos, setas, g) });
const CATALOGO = comGatilho(novoGatilho("comentario", { palavras: "quero, preço", respostas: ["Te mandei no direct! 💙"] }), [
  novoBloco("mensagem", "oi", { texto: "Oi, {nome}! Vi seu comentário." }),
  novoBloco("pergunta", "p", { texto: "Posso te mandar o catálogo?", opcoes: true, caminhos: [{ id: "s", nome: "Quero sim", quando: "sim" }] }),
  novoBloco("mensagem", "m", { partes: [novaParte("arquivo", "a", { caminho: "org/1.pdf", nome: "Catálogo.pdf" }), novaParte("link", "l", { texto: "E aqui tem tudo:", nome: "Ver a loja", caminho: "https://loja.com.br" })] }),
  novoBloco("acao", "t", { acao: "tag", valor: "Catálogo" }),
], "inicio seguir oi\noi seguir p\np s m\nm seguir t");
const comentario = (extra: Linha = {}) => ({ pessoa: "ana", username: "ana.lima", idComentario: "c1", publicacao: "post1", texto: "Quero! Qual o preço?", aoVivo: false, bruto: {}, ...extra });
const chegou = (id: string, body: string | null, extra: Linha = {}): Linha => ({ id, org_id: "org", contact_id: "c", direction: "inbound", body, message_type: "text", status: "delivered", created_at: ha(0), automatica: null, ...extra });
const escrever = async (b: ReturnType<typeof banco>, m: Linha, toque = false) => {
  b.t.instagram_messages.push(m);
  const fim = atenderDirect(b.db, conta, { igsid: "ana", contactId: "c", mensagemId: m.id, mid: m.id, toque });
  await vi.advanceTimersByTimeAsync(7_000);
  await fim;
};

beforeEach(() => {
  vi.useFakeTimers({ now: agora }); vi.spyOn(console, "error").mockImplementation(() => {}); vi.spyOn(Math, "random").mockReturnValue(0); recusar = () => null;
  let n = 0;
  meta.mockReset().mockImplementation(async (url: string, o: { body?: string }) => {
    const motivo = o.body ? recusar(JSON.parse(o.body), url) : null;
    return new Response(JSON.stringify(motivo ? { error: { message: motivo } } : url.includes("is_user_follow") ? { is_user_follow_business: true } : { message_id: `mid${++n}`, id: `r${n}`, recipient_id: "ana" }), { status: motivo ? 400 : 200 });
  });
  vi.stubGlobal("fetch", meta);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("comentário que vira conversa", () => {
  it("responde em público e manda UMA mensagem no direct, endereçada ao comentário", async () => {
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario());
    expect(pedidos()[0]).toEqual({ url: "c1/replies", corpo: { message: "Te mandei no direct! 💙" } });
    expect(diretas()).toHaveLength(1);
    expect(diretas()[0]).toMatchObject({ recipient: { comment_id: "c1" }, message: { text: "Oi! Vi seu comentário.\n\nPosso te mandar o catálogo?", quick_replies: [{ title: "Quero sim" }] } });
    expect(b.t.contacts[0]).toMatchObject({ first_name: "@ana.lima", instagram_igsid: "ana", lifecycle_stage: "lead" });
    expect(b.t.instagram_messages.map((m) => [m.message_type, m.automatica ?? null])).toEqual([["comment", null], ["comment_reply", "publico"], ["text", "pergunta"]]);
    expect(b.t.atendente_conversas[0]).toMatchObject({ telefone: "ig:ana", bloco: "p", fluxo_id: "f1", numero: "ig:ana" });
  });
  it("sem a palavra, sem fluxo: nem contato, nem conversa", async () => {
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario({ texto: "Que lindo" }));
    expect(meta).not.toHaveBeenCalled(); expect(b.t.contacts).toEqual([]); expect(b.t.instagram_disparos).toEqual([]);
  });
  it("a mesma pessoa comenta de novo no mesmo post, ou a Meta repete o aviso: nada sai outra vez", async () => {
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario());
    await atenderComentario(b.db, conta, comentario());
    await atenderComentario(b.db, conta, comentario({ idComentario: "c2" }));
    expect(diretas()).toHaveLength(1);
  });
  it("o Instagram recusa os botões: a pergunta vai por escrito, com as opções numeradas", async () => {
    recusar = (c) => ((c.message as Linha)?.quick_replies ? "Botões não aceitos" : null);
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario());
    expect(textoDo(diretas()[1])).toContain("1. Quero sim");
    expect(b.t.instagram_messages.filter((m) => m.status === "failed")).toEqual([]);
  });
  it("a resposta pública falhou: o direct vai do mesmo jeito, e quem administra vê o motivo", async () => {
    recusar = (_c, url) => (url.includes("/replies") ? "Sem permissão" : null);
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario());
    expect(diretas()).toHaveLength(1);
    expect(b.t.instagram_fluxos[0].ultimo_erro).toBe("A resposta pública não saiu: Sem permissão");
  });
  it("o direct falhou: não conta como disparo, o próximo comentário tenta de novo, e o aviso some quando dá certo", async () => {
    recusar = (_c, url) => (url.includes("/messages") ? "Fora do ar" : null);
    const b = banco({ fluxos: [CATALOGO] });
    await atenderComentario(b.db, conta, comentario());
    expect([b.t.instagram_disparos[0].erro, b.t.instagram_fluxos[0].ultimo_erro]).toEqual(["Fora do ar", "Fora do ar"]);
    recusar = () => null; meta.mockClear();
    await atenderComentario(b.db, conta, comentario({ idComentario: "c2" }));
    expect(diretas()).toHaveLength(1);
    expect(b.t.instagram_fluxos[0].ultimo_erro).toBeNull();
  });
  it("a conversa está com a equipe: o robô cala, em público e no direct", async () => {
    const b = banco({ fluxos: [CATALOGO], contatos: [{ id: "c", first_name: "Ana", instagram_igsid: "ana" }], estado: { pausado_ate: ha(-60) } });
    await atenderComentario(b.db, conta, comentario());
    expect(meta).not.toHaveBeenCalled(); expect(b.t.instagram_disparos).toEqual([]);
  });
  it("quem já conversava hoje recebe tudo, com arquivo e pausas: a janela está aberta", async () => {
    const f = comGatilho(novoGatilho("comentario"), [novoBloco("mensagem", "m", { partes: [novaParte("texto", "t", { texto: "Olha só" }), novaParte("imagem", "i", { caminho: "org/a.png" })] })], "inicio seguir m");
    const b = banco({ fluxos: [f], contatos: [{ id: "c", first_name: "Ana", instagram_igsid: "ana" }], mensagens: [chegou("x", "oi", { created_at: ha(30) })] });
    await atenderComentario(b.db, conta, comentario());
    expect(diretas().map((d) => d.recipient)).toEqual([{ comment_id: "c1" }, { id: "ana" }]);
    expect(diretas()[1].message).toEqual({ attachment: { type: "image", payload: { url: "https://x/org/a.png" } } });
  });
  it("limite de envios do dia: para, e o motivo fica escrito no fluxo", async () => {
    const b = banco({ fluxos: [CATALOGO], cota: false });
    await atenderComentario(b.db, conta, comentario());
    expect(diretas()).toHaveLength(0); expect(b.t.instagram_fluxos[0].ultimo_erro).toContain("limite de envios");
  });
});

describe("a conversa no direct", () => {
  const parada = { bloco: "p", fluxo_id: "f1", dados: {} };
  it("tocou no botão: sai o arquivo, o cartão com o link, e a tag entra", async () => {
    const b = banco({ fluxos: [CATALOGO], estado: parada });
    await escrever(b, chegou("m1", "Quero sim"), true);
    expect(diretas().map((d) => (d.message as { attachment: { type: string } }).attachment.type)).toEqual(["file", "template"]);
    expect(diretas()[1].message).toMatchObject({ attachment: { payload: { text: "E aqui tem tudo:", buttons: [{ type: "web_url", url: "https://loja.com.br", title: "Ver a loja" }] } } });
    expect(b.acoes).toEqual([{ tag: "Catálogo" }]);
  });
  const promo = comGatilho(novoGatilho("direct", { palavras: "promo" }), [novoBloco("mensagem", "x", { texto: "A promoção é esta." })], "inicio seguir x", "f2");
  const story = comGatilho(novoGatilho("story_resposta"), [novoBloco("mensagem", "x", { texto: "Que bom que gostou!" })], "inicio seguir x", "f3");
  const mencao = comGatilho(novoGatilho("story_mencao"), [novoBloco("mensagem", "x", { texto: "Obrigado por marcar a gente!" })], "inicio seguir x", "f4");
  const geral = comGatilho(novoGatilho("direct"), [novoBloco("mensagem", "x", { texto: "Olá, em que posso ajudar?" })], "inicio seguir x", "f5");
  it.each([
    ["a palavra vence o fluxo geral", chegou("m", "Tem promo hoje?"), "A promoção é esta."],
    ["qualquer mensagem cai no geral", chegou("m", "Bom dia"), "Olá, em que posso ajudar?"],
    ["respondeu a um story", chegou("m", "😍", { message_type: "story_reply" }), "Que bom que gostou!"],
    ["marcou a empresa no story", chegou("m", null, { message_type: "story_mention" }), "Obrigado por marcar a gente!"],
  ])("%s", async (_n, m, resposta) => {
    const b = banco({ fluxos: [geral, promo, story, mencao] });
    await escrever(b, m);
    expect(diretas().map(textoDo)).toEqual([resposta]);
    expect(b.t.instagram_disparos).toHaveLength(1);
  });
  it("no meio de uma pergunta, quem escreve a palavra de outro fluxo vai para ele; o resto continua onde estava", async () => {
    const b = banco({ fluxos: [CATALOGO, promo], estado: parada });
    await escrever(b, chegou("m1", "e a promo?"));
    expect(diretas().map(textoDo)).toEqual(["A promoção é esta."]);
    const c = banco({ fluxos: [CATALOGO, geral], estado: parada });
    meta.mockClear();
    await escrever(c, chegou("m1", "não entendi"));
    expect(textoDo(diretas()[0])).toContain("Não entendi.");
  });
  it("sem fluxo de story, a resposta ao story vale como mensagem", async () => {
    const b = banco({ fluxos: [geral] });
    await escrever(b, chegou("m", "oi", { message_type: "story_reply" }));
    expect(diretas()).toHaveLength(1);
  });
  it("o fluxo geral não recomeça logo depois de terminar, mas a palavra-chave sempre vale", async () => {
    const b = banco({ fluxos: [geral, promo], estado: { terminou_em: ha(10) } });
    await escrever(b, chegou("m1", "obrigada")); expect(diretas()).toHaveLength(0);
    await escrever(b, chegou("m2", "promo")); expect(diretas()).toHaveLength(1);
  });
  it("só entrega a quem segue, e pergunta ao Instagram na hora", async () => {
    const f = comGatilho(novoGatilho("direct"), [novoBloco("condicao", "q", { condicao: "segue" }), novoBloco("mensagem", "s", { texto: "Aqui está!" }), novoBloco("mensagem", "n", { texto: "Siga o perfil primeiro." })], "inicio seguir q\nq sim s\nq nao n");
    const b = banco({ fluxos: [f] });
    await escrever(b, chegou("m", "oi"));
    expect(diretas().map(textoDo)).toEqual(["Aqui está!"]);
  });
  it("texto maior que uma mensagem do Instagram sai em partes, sem perder nada", async () => {
    const texto = Array.from({ length: 60 }, (_, i) => `Frase número ${i + 1} com acentuação.`).join(" ");
    const b = banco({ fluxos: [comGatilho(novoGatilho("direct"), [novoBloco("mensagem", "x", { texto })], "inicio seguir x")] });
    await escrever(b, chegou("m", "oi"));
    const partes = diretas().map((d) => textoDo(d)!);
    expect(partes.length).toBeGreaterThan(1);
    expect(partes.every((t) => new TextEncoder().encode(t).length <= 1000)).toBe(true);
    expect(partes.join(" ")).toBe(texto);
  });
  it("a resposta de quem veio do comentário é contada", async () => {
    const b = banco({ fluxos: [CATALOGO], estado: parada });
    b.t.instagram_disparos.push({ id: "d", org_id: "org", igsid: "ana", respondeu_em: null, created_at: ha(5) });
    await escrever(b, chegou("m1", "Quero sim"), true);
    expect(b.t.instagram_disparos[0].respondeu_em).toBeTruthy();
  });
});

describe("prazo de “Não respondeu”", () => {
  const f = comGatilho(novoGatilho("comentario"), [novoBloco("pergunta", "p", { texto: "Quer?", espera: 60 }), novoBloco("acao", "t", { acao: "tag", valor: "Sumiu" }), novoBloco("pergunta", "l", { texto: "Ainda aí?" })], "inicio seguir p\np sem_resposta t\nt seguir l");
  const saiu = (extra: Linha = {}) => chegou("q", "Quer?", { direction: "outbound", automatica: "pergunta", created_at: ha(60), ...extra });
  it("quem só comentou não recebe outra mensagem, mas a tag entra e a pergunta segue de pé", async () => {
    const b = banco({ fluxos: [f], estado: { bloco: "p", fluxo_id: "f1" }, mensagens: [chegou("c", "quero", { message_type: "comment", created_at: ha(61) }), saiu()] });
    await cobrarNoInstagram(b.db, conta, { igsid: "ana", contactId: "c" });
    expect(diretas()).toEqual([]); expect(b.acoes).toEqual([{ tag: "Sumiu" }]);
    expect(b.t.atendente_conversas[0]).toMatchObject({ bloco: "p", prazo_em: null });
  });
  it("quem escreveu há menos de 24 horas é cobrado", async () => {
    const b = banco({ fluxos: [f], estado: { bloco: "p", fluxo_id: "f1" }, mensagens: [chegou("c", "oi", { created_at: ha(61) }), saiu()] });
    await cobrarNoInstagram(b.db, conta, { igsid: "ana", contactId: "c" });
    expect(diretas().map(textoDo)).toEqual(["Ainda aí?"]);
  });
});
