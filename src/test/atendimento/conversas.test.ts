// @vitest-environment jsdom
/**
 * As regras do Atendimento: quem é a mesma conversa, para onde vai a resposta e quando o
 * canal deixa responder. Eram os defeitos que faziam a página "bugar": a mesma pessoa em
 * três conversas, a resposta indo para o número antigo e a bolha vazia.
 */
import { describe, it, expect } from "vitest";
import {
  autorDaMensagem, filtrarConversas, identidadeCanonica, janelaDaConversa, modelosUtilizaveis, montarConversas, ondeAconteceu,
  prefixoDaUltima, preencherModelo, quandoNaLista, rotuloDaConversa, textoDaMensagem, tituloDoDia,
} from "@/components/atendimento/conversas";
import { assuntoDaResposta, corpoEmTexto } from "@/components/email/texto-do-email";
import type { ContatoDoAtendimento, MensagemUnificada } from "@/lib/api/atendimento";

let n = 0;
const msg = (p: Partial<MensagemUnificada>): MensagemUnificada => ({
  id: `m${++n}`, canal: "whatsapp", contact_id: null, deal_id: null, direction: "inbound", identidade: "5511987654321",
  texto: "oi", message_type: "text", status: "received", created_at: "2026-09-01T10:00:00Z", lido: true, user_id: null, ...p,
});
const ANA: ContatoDoAtendimento = { id: "ana", nome: "Ana Prado", email: "ana@clinica.com", phone: null, instagram_username: null, owner_id: null };

describe("a mesma pessoa é uma conversa só", () => {
  it("o celular com ou sem nono dígito, com ou sem pontuação", () => {
    for (const f of ["+55 11 98765-4321", "5511987654321", "551187654321", "(11) 98765-4321", "1187654321"]) {
      expect(identidadeCanonica("whatsapp", f)).toBe("5511987654321");
    }
    // Fixo não ganha dígito.
    expect(identidadeCanonica("whatsapp", "551133334444")).toBe("551133334444");
  });

  it("mensagem anterior ao cadastro entra na conversa do contato", () => {
    const c = montarConversas([
      msg({ identidade: "551187654321", created_at: "2026-09-01T10:00:00Z" }),
      msg({ contact_id: "ana", created_at: "2026-09-02T10:00:00Z" }),
    ], { ana: ANA });
    expect(c).toHaveLength(1);
    expect(c[0].mensagens).toHaveLength(2);
    expect(rotuloDaConversa(c[0])).toBe("Ana Prado");
  });

  it("canais diferentes da mesma pessoa continuam separados", () => {
    const c = montarConversas([msg({ contact_id: "ana" }), msg({ contact_id: "ana", canal: "instagram", identidade: "17841400000000001" })], { ana: ANA });
    expect(c.map((x) => x.canal).sort()).toEqual(["instagram", "whatsapp"]);
  });
});

describe("o estado da conversa", () => {
  it("responde para onde a pessoa escreveu por último, e não para o endereço antigo", () => {
    const [c] = montarConversas([
      msg({ contact_id: "ana", identidade: "5511911111111", created_at: "2026-09-01T10:00:00Z" }),
      msg({ contact_id: "ana", identidade: "5511922222222", created_at: "2026-09-02T10:00:00Z" }),
      msg({ contact_id: "ana", identidade: "5511911111111", direction: "outbound", created_at: "2026-09-03T10:00:00Z" }),
    ], { ana: ANA });
    expect(c.identidade).toBe("5511922222222");
    expect(c.aguardando).toBe(false);
  });

  it("conta só o que chegou e ninguém abriu", () => {
    const [c] = montarConversas([
      msg({ lido: false }), msg({ lido: false, created_at: "2026-09-02T10:00:00Z" }), msg({ created_at: "2026-09-03T10:00:00Z" }),
    ], {});
    expect(c.nao_lidas).toBe(2);
    expect(c.aguardando).toBe(true);
  });

  it("a mais recente vem primeiro, mesmo recebendo as mensagens fora de ordem", () => {
    const c = montarConversas([
      msg({ identidade: "5511900000002", created_at: "2026-09-05T10:00:00Z" }),
      msg({ identidade: "5511900000001", created_at: "2026-09-06T10:00:00Z" }),
      msg({ identidade: "5511900000002", created_at: "2026-09-07T10:00:00Z", texto: "última" }),
    ], {});
    expect(c.map((x) => x.identidade)).toEqual(["5511900000002", "5511900000001"]);
    expect(c[0].ultima.texto).toBe("última");
  });
});

describe("filtros e busca", () => {
  const lista = montarConversas([
    msg({ contact_id: "ana", texto: "Orçamento do ultrassom", lido: false }),
    msg({ identidade: "5521912345678", direction: "outbound" }),
    msg({ canal: "instagram", identidade: "17841400000000002", texto: "Vi a promoção" }),
  ], { ana: ANA });
  const filtrar = (f: Partial<Parameters<typeof filtrarConversas>[1]>) =>
    filtrarConversas(lista, { canal: "todos", fila: "todas", busca: "", ...f }).map(rotuloDaConversa);

  it("canal, não lidas e aguardando resposta", () => {
    expect(filtrar({ canal: "instagram" })).toEqual(["Instagram (sem nome)"]);
    expect(filtrar({ fila: "nao-lidas" })).toEqual(["Ana Prado"]);
    expect(filtrar({ fila: "aguardando" })).toHaveLength(2);
  });

  it("acha por nome sem acento, por texto e por parte do telefone", () => {
    expect(filtrar({ busca: "ANA" })).toEqual(["Ana Prado"]);
    expect(filtrar({ busca: "orcamento" })).toEqual(["Ana Prado"]);
    expect(filtrar({ busca: "promocao" })).toEqual(["Instagram (sem nome)"]);
    expect(filtrar({ busca: "(21) 91234" })).toHaveLength(1);
  });
});

describe("quando o canal deixa responder", () => {
  const agora = Date.parse("2026-09-10T12:00:00Z");
  const conversa = (p: Partial<MensagemUnificada>) => montarConversas([msg(p)], {})[0];
  const ha = (horas: number) => new Date(agora - horas * 3_600_000).toISOString();

  it("WhatsApp: livre até 24h, depois só com modelo", () => {
    expect(janelaDaConversa(conversa({ created_at: ha(23) }), agora)).toMatchObject({ podeEnviar: true, precisaDeModelo: false });
    expect(janelaDaConversa(conversa({ created_at: ha(25) }), agora)).toMatchObject({ podeEnviar: false, precisaDeModelo: true });
    expect(janelaDaConversa(conversa({ direction: "outbound", created_at: ha(1) }), agora).precisaDeModelo).toBe(true);
  });

  it("Instagram: até 7 dias, e só para contato cadastrado", () => {
    const ig = (horas: number, contact_id: string | null = "ana") => janelaDaConversa(conversa({ canal: "instagram", contact_id, created_at: ha(horas) }), agora);
    expect(ig(2).podeEnviar).toBe(true);
    expect(ig(48)).toMatchObject({ podeEnviar: true, aviso: expect.stringContaining("atendimento humano") });
    expect(ig(24 * 8).podeEnviar).toBe(false);
    expect(ig(2, null).podeEnviar).toBe(false);
  });

  it("Instagram: comentar não libera o direct nem espera resposta; responder nele, sim", () => {
    const comentou = msg({ canal: "instagram", contact_id: "ana", message_type: "comment", texto: "Quero!", created_at: ha(2) });
    const [so] = montarConversas([comentou, msg({ canal: "instagram", contact_id: "ana", direction: "outbound", message_type: "comment_reply", automatica: "publico", created_at: ha(2) })], { ana: ANA });
    expect(so.aguardando).toBe(false);
    expect(janelaDaConversa(so, agora)).toMatchObject({ podeEnviar: false, aviso: expect.stringContaining("só comentou") });
    expect(so.mensagens.map(ondeAconteceu)).toEqual(["Comentou na publicação", "Resposta pública"]);
    const [respondeu] = montarConversas([comentou, msg({ canal: "instagram", contact_id: "ana", created_at: ha(1) })], { ana: ANA });
    expect(respondeu.aguardando).toBe(true); expect(janelaDaConversa(respondeu, agora).podeEnviar).toBe(true);
  });

  it("campo bloqueado sempre explica por quê", () => {
    for (const horas of [25, 24 * 8]) for (const canal of ["whatsapp", "instagram"] as const) {
      const j = janelaDaConversa(conversa({ canal, contact_id: "ana", created_at: ha(horas) }), agora);
      if (!j.podeEnviar) expect(j.aviso).toBeTruthy();
    }
  });
});

describe("o que aparece na conversa", () => {
  it("mensagem sem texto diz o que é, em vez de bolha vazia", () => {
    expect(textoDaMensagem(msg({ texto: null, message_type: "image" }))).toEqual({ texto: "Imagem", apagado: true });
    expect(textoDaMensagem(msg({ texto: null, message_type: "qualquer_coisa" })).texto).toBe("Mensagem sem texto");
    expect(textoDaMensagem(msg({ texto: "[template:boas_vindas]" })).texto).toBe("Modelo enviado: Boas vindas");
  });

  it("e-mail vira texto com quebras e sem o histórico citado", () => {
    const html = '<style>p{}</style><p>Olá,</p><p>segue o pedido.</p><div class="gmail_quote">Em seg. Fulano escreveu:<blockquote>antigo</blockquote></div>';
    const texto = corpoEmTexto(html);
    expect(texto).toContain("Olá,\n");
    expect(texto).toContain("segue o pedido.");
    expect(texto).not.toContain("antigo");
    expect(corpoEmTexto(null)).toBe("");
  });

  it("o assunto ganha Re: uma vez só", () => {
    expect(assuntoDaResposta("Cotação")).toBe("Re: Cotação");
    expect(assuntoDaResposta("RE: Cotação")).toBe("RE: Cotação");
    expect(assuntoDaResposta(null)).toBe("Re: sua mensagem");
  });

  it("hoje mostra a hora, ontem diz ontem", () => {
    const agora = new Date(2026, 8, 10, 9);
    expect(quandoNaLista(new Date(2026, 8, 10, 8, 5).toISOString(), agora)).toBe("08:05");
    expect(quandoNaLista(new Date(2026, 8, 9, 23, 59).toISOString(), agora)).toBe("Ontem");
    expect(tituloDoDia(new Date(2026, 8, 10, 0, 1).toISOString(), agora)).toBe("Hoje");
  });
});

describe("modelos do WhatsApp", () => {
  const corpo = [{ type: "BODY", text: "Olá {{1}}, sobre {{2}} e {{1}}" }];

  it("só oferece o que dá para enviar daqui", () => {
    const m = modelosUtilizaveis([
      { name: "ok", language: "pt_BR", status: "APPROVED", components: corpo },
      { name: "pendente", language: "pt_BR", status: "PENDING", components: corpo },
      { name: "com_imagem", language: "pt_BR", status: "APPROVED", components: [{ type: "HEADER", format: "IMAGE" }, ...corpo] },
      { name: "botao", language: "pt_BR", status: "APPROVED", components: [...corpo, { type: "BUTTONS", buttons: [{ url: "https://x/{{1}}" }] }] },
      { name: "sem_corpo", language: "pt_BR", status: "APPROVED", components: null },
    ]);
    expect(m).toEqual([{ nome: "ok", idioma: "pt_BR", corpo: corpo[0].text, variaveis: 2 }]);
  });

  it("a variável em branco continua à vista", () => {
    expect(preencherModelo("Olá {{1}}, {{ 2 }}", ["Ana", " "])).toBe("Olá Ana, {{ 2 }}");
  });
});

describe("um número para a equipe toda", () => {
  const NOMES = { eu: "Lia Rocha", ana: "Ana Prado" };
  const saiu = (user_id: string | null) => msg({ direction: "outbound", user_id });

  it("cada resposta diz quem escreveu, menos para quem escreveu", () => {
    expect(autorDaMensagem(saiu("ana"), "eu", NOMES)).toBe("Ana Prado");
    expect(autorDaMensagem(saiu("eu"), "eu", NOMES)).toBeNull();
    expect(autorDaMensagem(msg({ user_id: "ana" }), "eu", NOMES)).toBeNull();
    expect(prefixoDaUltima(saiu("eu"), "eu", NOMES)).toBe("Você: ");
    expect(prefixoDaUltima(saiu("ana"), "eu", NOMES)).toBe("Ana: ");
    // Respondida direto no celular da empresa: não dá para saber quem foi.
    expect(prefixoDaUltima(saiu(null), "eu", NOMES)).toBe("Equipe: ");
    expect(prefixoDaUltima(msg({}), "eu", NOMES)).toBe("");
  });

  it("filas de quem é o quê", () => {
    const contatos = { ana: { ...ANA, owner_id: "eu" }, rui: { ...ANA, id: "rui", owner_id: "ana" }, sol: { ...ANA, id: "sol" } };
    const todas = montarConversas([msg({ contact_id: "ana", identidade: "1" }), msg({ contact_id: "rui", identidade: "2" }), msg({ contact_id: "sol", identidade: "3" }), msg({ identidade: "4" })], contatos);
    const fila = (f: "minhas" | "sem-responsavel", eu: string | null = "eu") => filtrarConversas(todas, { canal: "todos", fila: f, busca: "", eu }).map((c) => c.contact_id);
    expect(fila("minhas")).toEqual(["ana"]);
    expect(fila("sem-responsavel").sort()).toEqual([null, "sol"].sort());
    // Sem sessão ainda, "Minhas" é vazia, e não a de quem não tem responsável.
    expect(fila("minhas", null)).toEqual([]);
  });

  it("o número por QR code responde a qualquer hora", () => {
    const [velha] = montarConversas([msg({ created_at: "2026-01-01T10:00:00Z" })], {});
    const agora = Date.parse("2026-09-01T10:00:00Z");
    expect(janelaDaConversa(velha, agora)).toMatchObject({ podeEnviar: false, precisaDeModelo: true });
    expect(janelaDaConversa(velha, agora, true)).toMatchObject({ podeEnviar: true });
  });
});

describe("mensagem do atendente automático", () => {
  const robo = (automatica: string) => montarConversas([msg({}), msg({ direction: "outbound", automatica, created_at: "2026-09-01T10:01:00Z" })], {})[0];
  it("aviso que não resolve nada não tira a conversa da fila de espera; pergunta tira", () => {
    expect(["mensagem", "equipe"].map((m) => robo(m).aguardando)).toEqual([true, true]);
    expect(["ia", "pergunta"].map((m) => robo(m).aguardando)).toEqual([false, false]);
  });
  it("a equipe vê que foi o robô, e não um colega", () => {
    const m = robo("ia").ultima;
    expect(autorDaMensagem(m, "eu", {})).toBe("Atendente automático");
    expect(prefixoDaUltima(m, "eu", {})).toBe("Automático: ");
  });
});
