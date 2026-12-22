/**
 * Uma empresa não alcança nada da outra.
 *
 * O comportamento foi provado num Postgres de verdade, com duas empresas atacando uma à
 * outra. Aqui ficam as travas que impedem a volta dos mesmos buracos: função que roda por
 * cima da RLS aberta a quem não fez login, segredo ao alcance do navegador e função de
 * borda que confia no id que recebeu.
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";

const PASTA = "supabase/migrations";
const limpar = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--.*$/gm, "");
const ISOLAMENTO = "20261222150000_isolamento_entre_empresas.sql";
const migracoes = readdirSync(PASTA).filter((f) => f.endsWith(".sql")).sort();
const isolamento = limpar(readFileSync(`${PASTA}/${ISOLAMENTO}`, "utf8"));
const borda = (f: string) => readFileSync(`supabase/functions/${f}/index.ts`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("funções do banco que passam por cima da RLS", () => {
  it("a varredura tira o acesso sem login de todas as que existiam", () => {
    expect(isolamento).toMatch(/prosecdef/);
    expect(isolamento).toMatch(/REVOKE[^;]*FROM PUBLIC, anon/i);
  });

  /**
   * No Postgres, função nova nasce executável por QUALQUER um, inclusive `anon`. Foi assim
   * que a chave pública do site lia as métricas e a equipe de todas as empresas.
   */
  it("as que vierem depois nascem fechadas", () => {
    const abertas: string[] = [];
    for (const arquivo of migracoes.filter((f) => f >= ISOLAMENTO)) {
      const sql = limpar(readFileSync(`${PASTA}/${arquivo}`, "utf8"));
      for (const trecho of sql.split(/CREATE (?:OR REPLACE )?FUNCTION /i).slice(1)) {
        const nome = trecho.match(/^(?:public\.)?(\w+)/)![1];
        if (!/SECURITY DEFINER/i.test(trecho.slice(0, trecho.search(/AS \$/)))) continue;
        if (!new RegExp(`REVOKE[^;]*FUNCTION public\\.${nome}\\b[^;]*FROM PUBLIC, anon`, "i").test(sql)) abertas.push(`${arquivo}: ${nome}`);
      }
    }
    expect(abertas, "falta REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon").toEqual([]);
  });

  it("ninguém troca a própria empresa pelo perfil", () => {
    expect(isolamento).toMatch(/TRIGGER perfil_nao_troca_de_empresa[\s\S]{0,120}ON public\.profiles/);
  });
});

describe("funções de borda conferem de quem é", () => {
  it("o Gmail mexe só na caixa da pessoa ou da empresa", () => {
    for (const f of ["gmail-modify", "gmail-attachment", "gmail-labels"]) expect(borda(f), f).toContain("caixasDaPessoa(");
    expect(borda("gmail-sync")).toMatch(/scope_type\.eq\.org,user_id\.eq\.\$\{soDe\}/);
  });

  it("o anexo é procurado com a sessão da pessoa, para a RLS responder", () => {
    const src = borda("gmail-attachment");
    const i = src.indexOf('.from("emails")');
    expect(src.slice(i - 60, i)).toMatch(/await supabase\s*$/);
  });

  it("a automação recusa registro de outra organização", () => {
    expect(borda("process-automation")).toMatch(/dono\.org_id !== org_id/);
  });

  it("no Instagram, a assinatura de uma empresa não vale para a conta de outra", () => {
    expect(borda("instagram-webhook")).toMatch(/cred\.origem === "crm" && destino\.orgId !== orgDaConta/);
  });
});

describe("segredo não chega ao navegador", () => {
  it("nenhuma tela lê ou escreve as tabelas de segredo, nem a configuração do WhatsApp", () => {
    const telas = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/(^|\/)(test|integrations\/supabase)\//.test(f));
    for (const f of telas) {
      const src = readFileSync(`src/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      expect(src, f).not.toMatch(/from\("(whatsapp_secrets|gmail_oauth_tokens|instagram_secrets|instagram_app_secrets|org_secrets)"\)/);
      expect(src, f).not.toMatch(/from\("whatsapp_(config|connections|business_accounts)"\)\s*\.(insert|update|upsert|delete)/);
    }
  });
});
