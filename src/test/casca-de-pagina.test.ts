/**
 * A casca comum das páginas.
 *
 * O levantamento mediu por que a interface parece "esquisita e confusa", e a
 * causa nº 1 não é decoração: **o título muda de tamanho e de FONTE conforme a
 * tela**. `PageHeader` aparecia em 9 de 27 páginas; 16 montavam `<h1>` próprio
 * em quatro tamanhos (`text-2xl`, `text-xl sm:text-2xl`, `text-lg sm:text-xl`,
 * `text-[20px]`), herdando Nunito, enquanto o `PageHeader` usa Poppins.
 *
 * O espaçamento raiz também variava sem hierarquia: `space-y-3`, `space-y-4`,
 * `space-y-5`. Ter UM valor importa mais do que qual valor -- ritmo vertical só
 * é perceptível quando se repete.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const semComentarios = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

/**
 * Toda página INTERNA usa a casca. As exceções estão logo abaixo, cada uma com
 * o motivo -- e é a lista de exceções que impede a regra de virar decoração.
 */
const COM_CASCA = [
  "src/pages/Dashboard.tsx",
  "src/pages/Contacts.tsx",
  "src/pages/Deals.tsx",
  "src/pages/Companies.tsx",
  "src/pages/Produtos.tsx",
  "src/pages/Orcamentos.tsx",
  "src/pages/Activities.tsx",
  "src/pages/Reports.tsx",
  "src/pages/Plataforma.tsx",
];

/** Seções de Configurações: menu ao lado e título lidos de `secoes.ts`. */
const EM_CONFIGURACOES = [
  "src/pages/MyEmail.tsx",
  "src/pages/Team.tsx",
  "src/pages/Settings.tsx",
  "src/pages/SecuritySettings.tsx",
  "src/pages/Integrations.tsx",
];

/**
 * As que NÃO usam, e por quê. Cada motivo é diferente, e nenhum é "não deu
 * tempo" -- se fosse, estaria na lista de cima.
 */
const SEM_CASCA: Record<string, string> = {
  // Fora do app: cartão centralizado em tela cheia, sem barra lateral. A casca
  // pressupõe estar dentro do AppLayout.
  "src/pages/Login.tsx": "fora do app",
  "src/pages/EntrarComGoogle.tsx": "fora do app",
  "src/pages/ResetPassword.tsx": "fora do app",
  "src/pages/AcceptInvite.tsx": "fora do app",
  "src/pages/NotFound.tsx": "fora do app",
  // Públicas: o Google, a Meta e quem ainda não tem conta abrem.
  "src/pages/Termos.tsx": "fora do app",
  "src/pages/Privacidade.tsx": "fora do app",

  // Altura cheia: `h-[calc(100vh-3.5rem)]` com rolagem interna. O `space-y-4`
  // da casca quebraria o flex.
  "src/pages/Inbox.tsx": "altura cheia",
  // Era `Conversations.tsx`. A tela de um canal virou a dos três, com o mesmo
  // motivo para ficar fora da casca: lista e thread rolam por dentro.
  "src/pages/Atendimento.tsx": "altura cheia",
  // Conversas de um lado, a conversa do outro; cada uma rola por dentro.
  "src/pages/Agente.tsx": "altura cheia",
  // O quadro ocupa a tela e se move por dentro. O título é o do Atendimento.
  "src/pages/FluxoAutomatico.tsx": "altura cheia",
  "src/pages/FluxosDoInstagram.tsx": "parte do Atendimento",
  "src/pages/FluxoDoInstagram.tsx": "altura cheia",

  // Título editável no lugar: clicar no nome do negócio abre o campo. Não é
  // cabeçalho de página, é um controle.
  "src/pages/DealDetail.tsx": "título editável",

  // Pagina do CLIENTE, fora do CRM: ele nao tem conta. Barra lateral, busca e
  // menu da conta so criariam portas fechadas para quem abriu um link.
  "src/pages/OrcamentoPublico.tsx": "pagina publica, sem sessao",
};

describe("as telas internas usam a mesma casca", () => {
  /**
   * Toda página está classificada: ou usa a casca, ou tem motivo declarado.
   * Sem isto, uma página nova entra sem cabeçalho e ninguém percebe -- que é
   * exatamente como as 16 divergências apareceram.
   */
  it("nenhuma página fica fora das duas listas", () => {
    const todas = readdirSync("src/pages")
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => `src/pages/${f}`);
    const classificadas = new Set([...COM_CASCA, ...EM_CONFIGURACOES, ...Object.keys(SEM_CASCA)]);
    const orfas = todas.filter((f) => !classificadas.has(f));
    expect(orfas, `sem classificação:\n${orfas.join("\n")}`).toEqual([]);
  });

  it.each(Object.entries(SEM_CASCA))("%s fica de fora: %s", (arquivo) => {
    expect(readFileSync(arquivo, "utf8")).not.toContain("<PageShell");
  });

  it.each(COM_CASCA)("%s monta PageShell", (arquivo) => {
    const src = semComentarios(readFileSync(arquivo, "utf8"));
    // As telas já no padrão da plataforma usam `Pagina` (mesmo papel de casca).
    const noPadrao = src.includes('from "@/components/padrao"') && src.includes("<Pagina");
    if (noPadrao) return;
    expect(src).toContain('from "@/components/layout/PageShell"');
    expect(src).toContain("<PageShell");
  });

  it.each(EM_CONFIGURACOES)("%s monta TelaDaSecao, sem título próprio", (arquivo) => {
    const src = semComentarios(readFileSync(arquivo, "utf8"));
    expect(src).toContain('from "@/components/settings/ConfiguracoesLayout"');
    expect(src).toContain("<TelaDaSecao");
    expect(src).not.toContain("<h1");
  });

  /**
   * `<h1>` solto é o que fazia o título mudar de fonte entre telas vizinhas.
   * Só o `PageHeader` deve montar um.
   */
  it.each(COM_CASCA)("%s não monta título próprio", (arquivo) => {
    expect(semComentarios(readFileSync(arquivo, "utf8"))).not.toContain("<h1");
  });

  /**
   * O wrapper raiz vinha com três valores diferentes -- `space-y-3` em
   * Negócios, `space-y-4` em Contatos, `space-y-5` no Painel e em Metas. Agora
   * quem decide é o PageShell, e a página não repete a decisão.
   *
   * A verificação é sobre o COMPONENTE EXPORTADO, não sobre o arquivo: quase
   * todos têm funções auxiliares que devolvem formulários com `space-y-2`, e
   * essas decidem o próprio espaçamento com razão.
   */
  it.each(COM_CASCA)("%s abre direto na casca", (arquivo) => {
    const inteiro = semComentarios(readFileSync(arquivo, "utf8")).replace(/\n\s*(?=\n)/g, "");
    const src = inteiro.slice(inteiro.indexOf("export default function"));
    // Um fragmento em volta é só para as janelas que moram ao lado da casca.
    // Ancorado na indentação da raiz -- `  return (` com o elemento em quatro
    // espaços. As auxiliares ficam mais fundas, ou devolvem JSX de dentro de um
    // `if`, e não são confundidas com a raiz. (`Automations` tem uma
    // `renderTriggerConfig` cujo `return` vem ANTES do da página.)
    //
    // Uma asserção só, e é a que basta: se a raiz é o PageShell, a página não
    // está decidindo o próprio espaçamento. Proibir `<div className="space-y-"`
    // no arquivo inteiro reprovaria `SecuritySettings`, que tem `AuditLogTab` e
    // `SessionsTab` no escopo do módulo -- sub-componentes que decidem o
    // próprio respiro com razão.
    expect(src, "a raiz não abre em PageShell").toMatch(/\n {2}return \(\n {4}(<>\n\s+)?<(PageShell|Pagina)\b/);
  });

  it("o PageShell é quem fixa o ritmo vertical", () => {
    const src = readFileSync("src/components/layout/PageShell.tsx", "utf8");
    /*
     * `\s*` entre o `cn(` e o valor: a versão anterior casava o literal
     * `cn("space-y-4"` e quebrou quando o `cn` ganhou uma segunda linha, sem que
     * o invariante tivesse mudado -- o ritmo continua saindo daqui. Teste que
     * quebra por quebra de linha é teste que alguém desliga.
     */
    expect(src).toMatch(/cn\(\s*"flex min-w-0 flex-col gap-4"/);
  });

  /**
   * O modo de altura cheia é OPCIONAL, e tem de continuar sendo.
   *
   * Ele existe para o kanban, onde a coluna é que rola. Ligado por padrão,
   * transformaria toda página comprida num contêiner de rolagem interno -- e
   * lista longa quer rolar a página, não uma caixa dentro dela.
   */
  it("o preenchimento de altura é opt-in", () => {
    const src = readFileSync("src/components/layout/PageShell.tsx", "utf8");
    expect(src).toMatch(/preencherAltura = false/);
  });
});

describe("o PageHeader não carrega prop morta", () => {
  /**
   * `pattern` estava marcada no próprio código como "kept for API
   * compatibility, no longer used" -- e cinco páginas passavam valores
   * diferentes ("grid", "waves", "dots", "ticks", "diagonal") acreditando que
   * mudavam alguma coisa.
   */
  it("pattern saiu do componente", () => {
    expect(readFileSync("src/components/layout/PageHeader.tsx", "utf8")).not.toContain("pattern");
  });

  it.each([
    "src/pages/Reports.tsx",
    // Era `Conversations.tsx`, a tela de UM canal. Os três canais viraram
    // `Atendimento.tsx`, e é ela quem herda o cabeçalho -- e a regra.
    "src/pages/Atendimento.tsx",
    "src/pages/Activities.tsx",
    "src/pages/Companies.tsx",
  ])("%s não passa mais pattern", (arquivo) => {
    expect(readFileSync(arquivo, "utf8")).not.toMatch(/pattern="/);
  });
});

describe("Negócios usa um controle compartilhado para a visão", () => {
  const src = semComentarios(readFileSync("src/pages/Deals.tsx", "utf8"));

  /**
   * Era a quarta cópia escrita à mão do mesmo grupo de pílulas, com medidas
   * próprias e sem `aria-pressed` -- nenhuma das quatro anunciava a seleção
   * para leitor de tela.
   */
  /**
   * No padrão da plataforma a troca de visão mora no menu de pontos da barra.
   * Continua sendo um controle compartilhado que ANUNCIA a seleção: um grupo
   * de rádio do menu (`aria-checked`), e não pílulas escritas à mão.
   */
  it("a visão é um grupo de rádio do menu compartilhado", () => {
    expect(src).toContain("<MenuExibir");
    expect(src).toContain("valor: viewMode,");
    expect(src).toContain('const VISOES: ViewMode[] = ["kanban", "list", "forecast"]');
    expect(semComentarios(readFileSync("src/components/padrao/MenuExibir.tsx", "utf8"))).toContain("<DropdownMenuRadioGroup");
  });

  it("não sobrou grupo de pílulas à mão", () => {
    expect(src).not.toMatch(/rounded-md border border-border bg-muted\/50 p-0\.5/);
  });
});
