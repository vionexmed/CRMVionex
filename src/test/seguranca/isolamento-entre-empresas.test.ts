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
    /** Recriar com `CREATE OR REPLACE` guarda as permissões que ela já tinha. */
    const jaExistia = new Set<string>();
    for (const arquivo of migracoes) {
      const sql = limpar(readFileSync(`${PASTA}/${arquivo}`, "utf8"));
      for (const trecho of sql.split(/CREATE (?:OR REPLACE )?FUNCTION /i).slice(1)) {
        const nome = trecho.match(/^(?:public\.)?(\w+)/)![1];
        const assinatura = trecho.slice(0, Math.max(0, trecho.search(/RETURNS/i))).replace(/public\.|\s+/g, "").toLowerCase();
        const recriada = jaExistia.has(assinatura) && !new RegExp(`DROP FUNCTION[^;]*\\b${nome}\\b`, "i").test(sql);
        jaExistia.add(assinatura);
        if (arquivo < ISOLAMENTO || recriada) continue;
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

describe("o que a auditoria de dezembro de 2026 fechou", () => {
  const blindadas = limpar(readFileSync(`${PASTA}/20261223180000_empresas_blindadas.sql`, "utf8"));
  const comum = (f: string) => readFileSync(`supabase/functions/_shared/${f}.ts`, "utf8");

  it("a chave do formulário só cadastra lead, e a de sistema não serve no site", () => {
    expect(borda("public-api")).toMatch(/empresaDaChave\([^)]*"sistema"\)/);
    expect(borda("lead-capture")).toMatch(/empresaDaChave\([^)]*"formulario"\)/);
    expect(comum("chave-de-api")).toMatch(/data\.escopo !== escopo/);
  });

  it("quem conclui a autorização do Google e do Instagram é quem começou", () => {
    for (const f of ["gmail-oauth-callback", "instagram-oauth-callback"]) {
      const src = borda(f);
      const volta = src.indexOf("if (!concluindo) return redirecionar(");
      const confere = src.indexOf("await pessoaQueChama(req) !==");
      expect(volta, f).toBeGreaterThan(0);
      expect(confere, f).toBeGreaterThan(volta);
      expect(src.slice(0, confere), f).not.toMatch(/\.(insert|update|upsert)\(/);
    }
  });

  it("conta de anúncio e de Instagram ativa em outra empresa é recusada, e não transferida", () => {
    for (const f of ["google-ads-config", "instagram-oauth-callback"]) {
      expect(borda(f), f).toMatch(/c\.is_active && c\.org_id !== orgId/);
      expect(borda(f), f).not.toMatch(/onConflict: "(customer_id|ig_user_id)"/);
    }
  });

  it("todo endereço digitado por uma empresa passa pelo mesmo filtro", () => {
    expect(comum("fire-webhooks")).toContain("destinoPermitido(");
    expect(comum("whatsapp/evolution")).toContain("destinoPermitido(");
    expect(borda("process-automation")).toContain("destinoPermitido(");
  });

  it("nada usa um token do Meta comum a todas as empresas", () => {
    for (const f of ["meta-ads-sync", "meta-ads-mutate"]) expect(borda(f), f).not.toMatch(/META_ACCESS_TOKEN/);
  });

  it("o link do e-mail só leva a um endereço que estava no e-mail", () => {
    expect(borda("email-track")).toMatch(/body_html\?\.includes\(/);
  });

  it("convite não tira ninguém da própria empresa sem a pessoa confirmar", () => {
    expect(blindadas).toMatch(/_mudar_de_empresa boolean DEFAULT false/);
    expect(blindadas).toContain("precisa_confirmar");
  });

  it("a empresa nunca fica sem proprietário", () => {
    expect(blindadas).toMatch(/CREATE TRIGGER empresa_tem_dono BEFORE UPDATE OF role ON public\.user_roles/);
  });

  it("administrador remove quem está abaixo, e nunca outro administrador ou o proprietário", () => {
    const f = blindadas.slice(blindadas.indexOf("FUNCTION public.remove_org_member"));
    expect(f).toMatch(/NOT is_org_admin\(v_caller, v_org\)/);
    expect(f).toMatch(/NOT has_role\(v_caller, v_org, 'owner'\)\s+AND EXISTS \([^;]*role IN \('owner', 'admin'\)\)/);
  });

  it("sair ou trocar de conta esvazia o que estava em memória", () => {
    expect(readFileSync("src/contexts/AuthContext.tsx", "utf8")).toContain("cache.clear()");
  });

  /** Política nova por linha (`user_belongs_to_org`) é conferida a cada registro lido: com 100 empresas, segundos. */
  it("política nova usa minha_empresa(), conferida uma vez por consulta", () => {
    for (const arquivo of migracoes.filter((f) => f > "20261223180000_empresas_blindadas.sql")) {
      const sql = limpar(readFileSync(`${PASTA}/${arquivo}`, "utf8"));
      for (const p of sql.match(/CREATE POLICY[^;]*;/gi) ?? []) expect(p, arquivo).not.toMatch(/user_belongs_to_org\(|is_org_admin\(/);
    }
  });
});

describe("endereço que o cliente copia", () => {
  it("passa pelo domínio do CRM, e o vercel.json repassa cada um", () => {
    const regra = JSON.parse(readFileSync("vercel.json", "utf8")).rewrites[0];
    const lista = readFileSync("src/lib/endereco-publico.ts", "utf8").match(/FuncaoPublica = ([^;]+);/)![1].match(/[\w-]+(?=")/g)!;
    expect(regra.source).toContain(`(${lista.join("|")})`);
    const telas = (readdirSync("src/components", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    const comBanco = telas.filter((f) => /VITE_SUPABASE_URL/.test(readFileSync(`src/components/${f}`, "utf8")));
    expect(comBanco, "o endereço do banco não aparece em tela; o CALLBACK do Instagram é o cadastrado na Meta").toEqual(["crm/InstagramCard.tsx"]);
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
