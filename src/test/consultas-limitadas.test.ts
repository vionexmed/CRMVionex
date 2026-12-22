/**
 * Consulta sem teto trunca em 1000 EM SILÊNCIO.
 *
 * O PostgREST corta e não sinaliza: o registro some da tela e não há como saber
 * por quê. Já mordeu duas vezes neste projeto — a lista de contatos e o seletor
 * de Atividades — e o levantamento achou 55 consultas sem `.range()` nem
 * `.limit()`.
 *
 * Estes testes cobrem as que carregam por uso, não as de tabela de configuração
 * (funis, etapas, chaves de API), onde a contagem é naturalmente pequena e um
 * teto seria ruído.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ler = (p: string) => readFileSync(p, "utf8");
const semComentarios = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/**
 * Recorta UMA consulta encadeada: de `from("tabela")` até o ponto em que a
 * cadeia `.metodo(...)` acaba. Uma janela de N caracteres alcançaria a consulta
 * seguinte e reprovaria por vizinhança em vez de por comportamento.
 */
function trechoDaConsulta(src: string, tabela: string): string {
  const i = src.indexOf(`from("${tabela}")`);
  if (i < 0) return "";
  const resto = src.slice(i);
  // Cada elo é `.nome(` com parênteses equilibrados; para no primeiro caractere
  // que não continua a cadeia.
  let fim = resto.indexOf("(") + 1;
  let profundidade = 1;
  while (fim < resto.length) {
    const c = resto[fim];
    if (c === "(") profundidade++;
    else if (c === ")") {
      profundidade--;
      if (profundidade === 0) {
        const proximo = resto.slice(fim + 1).match(/^\s*\.\w+\s*\(/);
        if (!proximo) return resto.slice(0, fim + 1);
        // +1 porque `proximo` foi casado a partir de fim+1; sem ele a posição
        // cai SOBRE o "(", que a volta seguinte conta de novo e dessincroniza a
        // profundidade -- o recorte então engole as consultas de baixo.
        fim += proximo[0].length + 1;
        profundidade = 1;
        continue;
      }
    }
    fim++;
  }
  return resto;
}

describe("as consultas que crescem com o uso têm teto", () => {
  /**
   * `AtRiskPanel` baixava a tabela `activities` INTEIRA toda vez que o painel
   * abria, e usa só três campos. As regras de risco padrão olham de 7 a 21 dias,
   * então atividade mais antiga que o corte não muda decisão nenhuma.
   */
  it("AtRiskPanel limita as atividades e escolhe as colunas", () => {
    const src = semComentarios(ler("src/components/crm/AtRiskPanel.tsx"));
    // Recorta ATÉ a vírgula que fecha esta consulta, não uma janela de N
    // caracteres: logo abaixo vêm `pipeline_stages` e `risk_rules`, que usam
    // `select("*")` com razão -- são tabelas de configuração, e uma janela fixa
    // reprovaria o arquivo por causa delas.
    const consulta = trechoDaConsulta(src, "activities");
    expect(consulta).toMatch(/\.limit\(\d+\)/);
    expect(consulta).not.toContain('select("*")');
  });

  /**
   * O mesmo painel também baixava `deals` e `contacts` inteiros com
   * `select("*")`. O corte de 1000 do PostgREST já acontecia -- em silêncio e
   * em ordem arbitrária. Declarar o teto com `updated_at` ascendente faz o
   * descarte cair sobre quem tem MENOS risco, não sobre quem calhar.
   */
  it.each(["deals", "contacts"])(
    "AtRiskPanel ordena %s pelo mais parado antes de cortar",
    (tabela) => {
      const consulta = trechoDaConsulta(
        semComentarios(ler("src/components/crm/AtRiskPanel.tsx")),
        tabela,
      );
      expect(consulta).toMatch(/\.limit\(\d+\)/);
      expect(consulta).not.toContain('select("*")');
      expect(consulta).toMatch(/order\("updated_at", \{ ascending: true/);
    },
  );

  /** Roda ao ABRIR o modal, e aparecia como demora entre clicar e a janela responder. */
  it("EmailComposeModal limita o que carrega ao abrir", () => {
    const src = semComentarios(ler("src/components/crm/EmailComposeModal.tsx"));
    // Contatos e negócios vêm dos seletores compartilhados, que paginam e só carregam ao abrir.
    expect(src).toContain("<SeletorDeContato");
    expect(trechoDaConsulta(src, "contacts"), "o contato é lido um de cada vez").toMatch(/\.eq\("id",/);
    for (const tabela of ["emails", "email_templates"]) {
      const consulta = trechoDaConsulta(src, tabela);
      expect(consulta, `consulta a ${tabela} não encontrada`).not.toBe("");
      expect(consulta, `consulta a ${tabela} sem teto`).toMatch(/\.limit\(\d+\)/);
    }
  });

  it("activitiesApi.list pagina em blocos, com desempate, em vez de parar em 1000", () => {
    const src = semComentarios(ler("src/lib/api/activities.ts"));
    const lista = src.slice(src.indexOf("  list:"), src.indexOf("  create:"));
    expect(lista).toContain("buscarEmBlocos<Activity>");
    expect(lista).toContain('.order("id")');
    expect(lista).not.toContain(".limit(1000)");
  });
});

describe("Reports confere o erro das sete consultas", () => {
  const src = semComentarios(ler("src/pages/Reports.tsx"));

  /**
   * Cada resultado virava `|| []` e o erro sumia. Falha de rede ou de RLS
   * produzia um relatório com zeros — e zero é uma AFIRMAÇÃO: alguém lê "nenhuma
   * venda no período" e decide com base nisso.
   */
  it("verifica erro antes de exibir número", () => {
    // `buscarEmBlocos` lança sozinho; as três consultas diretas precisam pedir.
    expect(src.match(/buscarEmBlocos</g)).toHaveLength(4);
    expect(src.match(/\.throwOnError\(\)/g)).toHaveLength(3);
    expect(src).toContain("base.isError && !base.data");
  });

  it("o estado de carregando é lido, não só escrito", () => {
    // Era `const [, setLoading]` — escrito e descartado.
    expect(src).not.toMatch(/const \[, setLoading\]/);
    expect(src).toContain("<LoadingState");
    expect(src).toContain("<ErrorState");
  });
});

/**
 * A varredura completa: nenhuma consulta a tabela que cresce fica sem teto nem
 * paginação.
 *
 * As tabelas de CONFIGURAÇÃO ficam de fora de propósito — funis, etapas, chaves
 * de API, motivos de perda. A contagem ali é naturalmente pequena e um teto
 * seria ruído que ninguém mantém.
 */
describe("nenhuma consulta a tabela que cresce fica solta", () => {
  const CRESCEM = ["contacts", "deals", "activities", "companies", "email_sequence_enrollments"];

  function arquivos(dir: string, saida: string[] = []): string[] {
    for (const nome of readdirSync(dir)) {
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) {
        if (nome !== "test") arquivos(caminho, saida);
      } else if (/\.tsx?$/.test(nome)) saida.push(caminho);
    }
    return saida;
  }

  it("varre src inteiro", () => {
    const soltas: string[] = [];
    for (const arquivo of arquivos("src")) {
      const src = readFileSync(arquivo, "utf8");
      for (const m of src.matchAll(/\.from\("(\w+)"\)/g)) {
        if (!CRESCEM.includes(m[1])) continue;
        const trecho = src.slice(m.index!, m.index! + 500);
        if (!/\.select\(/.test(trecho.slice(0, 200))) continue;
        /*
         * ESCRITA não tem teto de linhas.
         *
         * `.insert(...).select("id")` devolve o que ACABOU de ser escrito -- o
         * corte de 1000 do PostgREST não se aplica, e exigir `.limit()` ali
         * pediria para limitar a própria escrita.
         *
         * Sem esta linha o varredor reprovava a criação de empresas na
         * importação, que é um insert com `.select()` para amarrar os ids.
         */
        const antesDoSelect = trecho.slice(0, trecho.indexOf(".select("));
        if (/\.(insert|upsert|update|delete)\(/.test(antesDoSelect)) continue;
        // `count: "exact", head: true` não traz LINHA nenhuma -- devolve só o
        // número, e o corte de 1000 não se aplica.
        if (/count: "exact", head: true/.test(trecho.slice(0, 200))) continue;
        // `.in(...)` já é limitado pela lista de ids que o chamador tem.
        if (/\.limit\(|\.range\(|\.single\(\)|\.maybeSingle\(\)|\.in\(/.test(trecho.slice(0, 450))) continue;
        soltas.push(`${arquivo}:${src.slice(0, m.index!).split("\n").length}  ${m[1]}`);
      }
    }
    expect(soltas, `sem teto nem paginação:\n${soltas.join("\n")}`).toEqual([]);
  });
});

describe("limitar e paginar são escolhas diferentes", () => {
  it("os seletores de contato paginam", () => {
    // Um destinatário que some do seletor não tem explicação em tela.
    for (const arquivo of ["src/lib/api/contacts.ts", "src/lib/api/emails.ts"]) {
      expect(semComentarios(readFileSync(arquivo, "utf8")), arquivo).toContain("buscarEmBlocos");
    }
  });

  /**
   * O laço estava escrito duas vezes em `api/contacts.ts`, e as outras dez
   * consultas que precisavam dele não o tinham.
   */
  it("o laço de paginação existe em um lugar só", () => {
    const soltos: string[] = [];
    for (const arquivo of ["src/lib/api/contacts.ts", "src/lib/api/emails.ts"]) {
      const src = semComentarios(readFileSync(arquivo, "utf8"));
      if (/const CHUNK = 1000/.test(src)) soltos.push(arquivo);
    }
    expect(soltos, soltos.join("\n")).toEqual([]);
  });

  it("para no bloco incompleto, que é o único sinal do PostgREST", () => {
    const src = readFileSync("src/lib/paginar.ts", "utf8");
    expect(src).toMatch(/data\.length < BLOCO/);
  });
});
