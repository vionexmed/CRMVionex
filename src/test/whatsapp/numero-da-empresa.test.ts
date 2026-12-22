/**
 * Por qual número a mensagem sai, agora que ele é da empresa e não de cada pessoa.
 *
 * O erro que importa aqui é escrever pelo celular de um COLEGA: a automação pegava a
 * primeira conexão ativa que achasse.
 */
import { describe, it, expect } from "vitest";
import { escolherConexao, origemDa, type Conexao } from "../../../supabase/functions/_shared/whatsapp/conexao.ts";

const c = (id: string, p: Partial<Conexao> = {}): Conexao => ({
  id, user_id: null, scope_type: "org", provider: "evolution", phone_number_id: `n-${id}`, instance_name: null, display_phone_number: null, ...p,
});
const EMPRESA = c("empresa");
const DA_ANA = c("ana", { scope_type: "user", user_id: "ana" });
const DO_RUI = c("rui", { scope_type: "user", user_id: "rui" });

describe("escolherConexao()", () => {
  it("todos saem pelo número da empresa", () => {
    for (const userId of ["ana", "rui", "novato", null]) {
      expect(escolherConexao([DA_ANA, DO_RUI, EMPRESA], { userId })?.id).toBe("empresa");
    }
  });

  it("a conversa que já corre no número pessoal continua nele, só para o dono", () => {
    expect(escolherConexao([DA_ANA, EMPRESA], { userId: "ana", daConversa: "ana" })?.id).toBe("ana");
    expect(escolherConexao([DA_ANA, EMPRESA], { userId: "rui", daConversa: "ana" })?.id).toBe("empresa");
  });

  it("nunca pelo número de um colega, nem quando é o único", () => {
    expect(escolherConexao([DA_ANA], { userId: "rui" })).toBeNull();
    expect(escolherConexao([DA_ANA], { userId: null, daConversa: "ana" })).toBeNull();
    expect(escolherConexao([DA_ANA], { userId: "ana" })?.id).toBe("ana");
  });

  it("a origem é a instância na Evolution e o número na Meta", () => {
    expect(origemDa(c("x", { instance_name: "inst" }))).toBe("inst");
    expect(origemDa(c("x"))).toBe("n-x");
  });
});
