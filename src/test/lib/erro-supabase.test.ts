/**
 * "[object Object]" é um erro de tela mascarando um erro de operação.
 *
 * O padrão espalhado pelas telas era `e instanceof Error ? e.message : String(e)`.
 * `PostgrestError` é um objeto simples, não instância de `Error`: o instanceof dá
 * falso, cai no `String(e)`, e o toast exibe "[object Object]".
 *
 * Aconteceu de verdade ao excluir um contato de teste: a mensagem real era
 * violação de chave estrangeira -- perfeitamente diagnosticável -- e ficou
 * invisível.
 */
import { describe, it, expect, vi } from "vitest";
import { mensagemErro } from "@/lib/erro-supabase";

describe("mensagemErro", () => {
  it("nunca devolve [object Object]", () => {
    const casos: unknown[] = [
      { message: "boom" },
      { code: "23503" },
      {},
      null,
      undefined,
      42,
      [],
      new Error("erro real"),
      "texto solto",
    ];
    for (const c of casos) {
      expect(mensagemErro(c)).not.toContain("[object");
      expect(mensagemErro(c).trim().length).toBeGreaterThan(0);
    }
  });

  it("lê o campo message de um erro do PostgREST", () => {
    // O caso exato que falhava: objeto simples, não instância de Error.
    const erro = {
      message: 'update or delete on table "contacts" violates foreign key constraint',
      code: "23503",
      details: 'Key is still referenced from table "deals".',
      hint: null as string | null,
    };
    const m = mensagemErro(erro);
    expect(m).toContain("ligadas a este item");
  });

  it("o inglês do banco fica no console, e não na tela", () => {
    const cru = vi.spyOn(console, "error").mockImplementation(() => {});
    const m = mensagemErro(Object.assign(new Error('null value in column "name" violates not-null constraint'), { code: "23502" }));
    expect(m).toBe("Falta preencher um campo obrigatório.");
    expect(cru).toHaveBeenCalledWith("[banco]", "23502", expect.stringContaining("null value"));
    cru.mockRestore();
  });

  it("o que o nosso banco escreveu vale mais que a tradução do código", () => {
    expect(mensagemErro({ code: "42501", message: "Só o proprietário muda papéis." })).toBe("Só o proprietário muda papéis.");
  });

  it("internet caída tem frase própria, em qualquer navegador", () => {
    for (const m of ["Failed to fetch", "Load failed", "TypeError: Failed to fetch"]) expect(mensagemErro(new TypeError(m))).toMatch(/Sem conexão/);
  });

  it("prefere a mensagem de um Error de verdade", () => {
    expect(mensagemErro(new Error("falhou aqui"))).toBe("falhou aqui");
  });

  it("traduz permissão recusada pela RLS", () => {
    expect(mensagemErro({ code: "42501" })).toContain("permissão");
  });

  /**
   * PGRST200 é embed apontando para relação inexistente — o bug que fazia
   * clicar num negócio devolver o usuário para a lista. Ver
   * src/test/api/embed-com-fk.test.ts.
   */
  it("traduz relação inexistente no embed", () => {
    expect(mensagemErro({ code: "PGRST200" })).toContain("do nosso lado");
  });

  it("um Error sem mensagem não vira string vazia", () => {
    expect(mensagemErro(new Error("")).trim().length).toBeGreaterThan(0);
  });
});

/**
 * O padrão estava em SEIS telas, não só em Contatos -- eram 12 lugares onde uma
 * falha do banco apareceria como "[object Object]". A que o usuário encontrou
 * foi a de excluir contato; as outras onze esperavam a vez.
 */
describe("nenhuma tela usa o padrão que produzia [object Object]", () => {
  const telas = [
    "src/App.tsx",
    "src/components/settings/SessionsPanel.tsx",
    "src/pages/Deals.tsx",
    "src/pages/AcceptInvite.tsx",
    "src/pages/Contacts.tsx",
  ];

  it.each(telas)("%s", async (arq) => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(arq, "utf8");
    expect(src).not.toMatch(/instanceof Error \? e(rr)?\.message : String\(e(rr)?\)/);
    expect(src).toMatch(/mensagemErro|useAcao/);
  });
});
