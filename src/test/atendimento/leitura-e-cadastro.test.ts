/** O que o Atendimento pede ao banco (migração 20261222130000). */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const SQL = readFileSync("supabase/migrations/20261222130000_atendimento_lido_e_ao_vivo.sql", "utf8").replace(/--.*$/gm, "");
const CONVERSAS = readFileSync("src/components/atendimento/conversas.ts", "utf8");
const funcao = (nome: string) => {
  const i = SQL.indexOf(`FUNCTION public.${nome}`);
  expect(i, nome).toBeGreaterThan(-1);
  return SQL.slice(i, SQL.indexOf("$$;", i));
};

describe("a mesma pessoa, com e sem o nono dígito", () => {
  /** Tela e banco juntam a conversa pela MESMA regra: divergindo, marcar como lida erra a conversa. */
  it("a regra do telefone é igual dos dois lados", () => {
    const noBanco = funcao("telefone_canonico").match(/~ '([^']+)'/)![1];
    const naTela = CONVERSAS.match(/return \/(\^55.*?)\/\.test/)![1];
    const normal = (r: string) => r.replace(/\\d/g, "[0-9]");
    expect(normal(naTela)).toBe(normal(noBanco));
  });
});

describe("achar o contato pelo telefone", () => {
  /**
   * O índice do telefone é parcial (`WHERE phone IS NOT NULL`): consulta que não repete a condição lê todos os
   * contatos da empresa a cada mensagem. Vale a última versão de cada função.
   */
  it("toda busca repete a condição do índice", () => {
    const ultima = new Map<string, string>();
    for (const arquivo of readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort()) {
      const sql = readFileSync(`supabase/migrations/${arquivo}`, "utf8").replace(/--.*$/gm, "");
      for (const trecho of sql.split(/CREATE (?:OR REPLACE )?FUNCTION public\./i).slice(1)) ultima.set(trecho.match(/^\w+/)![0], trecho.split("$$;")[0]);
    }
    const buscas = [...ultima].flatMap(([nome, corpo]) => corpo.split(";").filter((c) => c.includes("telefone_canonico(c.phone)")).map((c) => [nome, c] as const));
    expect(buscas.map(([nome]) => nome).sort()).toEqual(["cadastrar_da_conversa", "contato_do_whatsapp"]);
    for (const [nome, consulta] of buscas) expect(consulta, nome).toMatch(/c\.phone IS NOT NULL AND public\.telefone_canonico\(c\.phone\)/);
  });
});

describe("segurança das duas funções", () => {
  it.each(["marcar_atendimento_lido", "cadastrar_da_conversa"])("%s confere a organização de quem chama", (nome) => {
    const corpo = funcao(nome);
    if (/SECURITY DEFINER/.test(corpo)) expect(corpo).toMatch(/user_belongs_to_org|get_user_org|auth\.uid\(\)/);
    expect(corpo).toContain("SET search_path");
  });
});

describe("tempo real", () => {
  it("o Instagram avisa a tela", () => {
    expect(SQL).toMatch(/supabase_realtime[\s\S]{0,400}instagram_messages|instagram_messages[\s\S]{0,400}supabase_realtime/);
  });
});
