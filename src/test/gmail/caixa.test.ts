/** As regras da caixa de e-mail e do texto que sai para o cliente. */
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import type { Email } from "@/lib/api/emails";
import { acoesPara, assuntoDoEncaminhado, corpoDoEncaminhado, destinatariosDaResposta, naPasta, numeroDaPasta, opcoesDeAdiamento, PASTAS, temMaisGente } from "@/components/email/caixa";
import { paraHtml, paraTexto, preencherVariaveis, separarEnderecos, textoParaHtml, variaveisSobrando } from "@/lib/email-composto";

const email = (p: Partial<Email>): Email => ({
  id: "1", direction: "inbound", from_email: "Ana <ana@clinica.com>", to_emails: ["eu@vionex.com"], cc_emails: [], subject: "Proposta",
  is_archived: false, is_trashed: false, is_spam: false, is_starred: false, is_read: false, importance: "normal", snoozed_until: null,
  sent_at: "2026-12-20T12:00:00Z", created_at: "2026-12-20T12:00:00Z", ...p,
}) as unknown as Email;

describe("em que pasta está", () => {
  it("lixeira e spam não aparecem em nenhuma outra", () => {
    for (const p of [{ is_trashed: true }, { is_spam: true }]) {
      const onde = PASTAS.filter((x) => naPasta(email({ is_starred: true, importance: "high", ...p }), x.id)).map((x) => x.id);
      expect(onde).toEqual([p.is_trashed ? "trash" : "spam"]);
    }
  });

  it("adiado sai da entrada e volta sozinho na hora marcada", () => {
    const e = email({ snoozed_until: "2026-12-22T12:00:00Z" });
    const antes = new Date("2026-12-22T11:00:00Z"), depois = new Date("2026-12-22T13:00:00Z");
    expect([naPasta(e, "inbox", antes), naPasta(e, "snoozed", antes)]).toEqual([false, true]);
    expect([naPasta(e, "inbox", depois), naPasta(e, "snoozed", depois)]).toEqual([true, false]);
  });

  it("o número da entrada é o que falta ler", () => {
    expect(numeroDaPasta([email({}), email({ is_read: true }), email({ is_archived: true })], "inbox")).toBe(1);
  });

  it("as ações vêm do estado da mensagem", () => {
    expect(acoesPara([email({ is_trashed: true })])).toEqual(["restaurar"]);
    expect(acoesPara([email({ is_archived: true })])[0]).toBe("desarquivar");
    expect(acoesPara([email({ direction: "outbound" })])).toEqual(["lixeira"]);
    expect(acoesPara([])).toEqual([]);
  });
});

describe("a quem responder", () => {
  it("nunca a mim, e sem repetir", () => {
    const e = email({ to_emails: ["Eu <EU@vionex.com>", "bruno@clinica.com"], cc_emails: ["ana@clinica.com", "caio@clinica.com"] });
    expect(destinatariosDaResposta(e, "responder", "eu@vionex.com")).toEqual({ para: ["ana@clinica.com"], cc: [] });
    expect(destinatariosDaResposta(e, "todos", "eu@vionex.com")).toEqual({ para: ["ana@clinica.com", "bruno@clinica.com"], cc: ["caio@clinica.com"] });
    expect(temMaisGente(e, "eu@vionex.com")).toBe(true);
    expect(temMaisGente(email({}), "eu@vionex.com")).toBe(false);
  });

  it("responder ao que eu enviei continua com quem recebeu", () => {
    const e = email({ direction: "outbound", from_email: "eu@vionex.com", to_emails: ["ana@clinica.com"] });
    expect(destinatariosDaResposta(e, "responder", "eu@vionex.com").para).toEqual(["ana@clinica.com"]);
  });

  it("encaminhar leva a mensagem original", () => {
    const corpo = corpoDoEncaminhado("Veja <isto>", email({}), "<p>Original</p>");
    expect(corpo).toContain("Veja &lt;isto&gt;");
    expect(corpo).toContain("Ana &lt;ana@clinica.com&gt;");
    expect(corpo).toContain("<p>Original</p>");
    expect([assuntoDoEncaminhado("Proposta"), assuntoDoEncaminhado("Enc: Proposta"), assuntoDoEncaminhado(null)]).toEqual(["Fwd: Proposta", "Enc: Proposta", "Fwd: (sem assunto)"]);
  });
});

describe("adiar", () => {
  it("no domingo, amanhã já é segunda; na segunda, a próxima é daqui a sete dias", () => {
    const rotulos = (d: Date) => opcoesDeAdiamento(d).map((o) => o.rotulo);
    expect(rotulos(new Date(2026, 11, 20, 10))).not.toContain("Segunda-feira às 8h");
    expect(opcoesDeAdiamento(new Date(2026, 11, 21, 10)).at(-1)!.ate).toEqual(new Date(2026, 11, 28, 8));
    expect(opcoesDeAdiamento(new Date(2026, 11, 22, 10)).at(-1)!.ate).toEqual(new Date(2026, 11, 28, 8));
  });
});

describe("o texto que sai", () => {
  it("quebras de linha chegam, e o que se digita não vira HTML", () => {
    const html = textoParaHtml("Olá,\r\n\r\nLinha 1\nLinha 2 <b>");
    expect(html.match(/<p /g)).toHaveLength(2);
    expect(html).toContain("Linha 1<br/>Linha 2 &lt;b&gt;");
    expect(paraTexto(html)).toBe("Olá,\n\nLinha 1\nLinha 2 <b>");
  });

  it("modelo em HTML passa intacto", () => {
    const modelo = "<table><tr><td>Oi</td></tr></table>";
    expect(paraHtml(modelo)).toBe(modelo);
    expect(paraTexto(modelo)).toBe(modelo);
  });

  it("variável sem valor não some: é avisada antes de sair", () => {
    const t = preencherVariaveis("Olá, {{primeiro_nome}} da {{empresa}}", { primeiro_nome: "Ana", empresa: null });
    expect(t).toBe("Olá, Ana da {{empresa}}");
    expect(variaveisSobrando(t)).toEqual(["{{empresa}}"]);
    expect(separarEnderecos("a@x.com; b@x.com, ")).toEqual(["a@x.com", "b@x.com"]);
  });
});

describe("a resposta entra na mesma conversa", () => {
  it("o envio leva a mensagem respondida e a função monta os cabeçalhos", () => {
    expect(readFileSync("src/components/email/LeituraDeEmail.tsx", "utf8")).toContain("reply_to_message_id: encaminhando ? null : email.message_id");
    expect(readFileSync("supabase/functions/gmail-send/index.ts", "utf8")).toMatch(/In-Reply-To: .*References: /);
  });

  it("a lista não baixa o corpo de cada mensagem", () => {
    const colunas = readFileSync("src/lib/api/emails.ts", "utf8").match(/const COLUNAS =[^;]*;/)![0];
    expect(colunas).toContain("subject");
    expect(colunas).not.toMatch(/body_html/);
  });
});
