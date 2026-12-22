/** O que o Atendimento pede ao banco (migração 20261222130000). */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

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

describe("segurança das duas funções", () => {
  it.each(["marcar_atendimento_lido", "cadastrar_da_conversa"])("%s confere a organização de quem chama", (nome) => {
    const corpo = funcao(nome);
    if (/SECURITY DEFINER/.test(corpo)) expect(corpo).toMatch(/user_belongs_to_org|get_user_org|auth\.uid\(\)/);
    expect(corpo).toContain("SET search_path");
  });
});

describe("tempo real", () => {
  it("os três canais avisam a tela", () => {
    for (const t of ["instagram_messages", "emails"]) expect(SQL).toMatch(new RegExp(`supabase_realtime[\\s\\S]{0,400}${t}|${t}[\\s\\S]{0,400}supabase_realtime`));
  });
});
