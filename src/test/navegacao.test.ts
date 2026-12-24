/**
 * Os destinos do sistema.
 *
 * A barra lateral e a barra inferior do celular mantinham listas SEPARADAS, e
 * elas divergiram sem que ninguém percebesse: 13 telas eram inalcançáveis no
 * celular, e a primeira aba da barra inferior -- rotulada "Home" -- apontava
 * para `/`, que é o LOGIN.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { NAV_SECTIONS, ABAS_CELULAR, MENU_DA_CONTA, getListaDaLateral, gruposDoMenuMais } from "@/components/layout/navegacao";
import { GRUPOS_DE_SECOES, gruposVisiveis, secaoAberta } from "@/components/settings/secoes";

const APP = readFileSync("src/App.tsx", "utf8");
/** Área e destinos como o menu os mostra. */
const NAV_GRUPOS = NAV_SECTIONS.map((s) => ({ label: s.label, items: s.items.map((i) => ({ title: i.label, url: i.path, adminOnly: i.adminOnly })) }));

/** Os `path=` do roteador, que é o que de fato existe. */
const ROTAS = new Set(
  [...APP.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]),
);

describe("todo destino do menu existe no roteador", () => {
  /**
   * O par que motivou tudo: `/` é o Login, e a aba principal do celular
   * apontava para lá. Um destino escrito errado não dá erro nenhum -- leva a
   * `NotFound` ou, pior, a uma tela que não é a esperada.
   */
  const destinos = NAV_GRUPOS.flatMap((g) => g.items.map((i) => i.url));

  it.each(destinos)("%s é uma rota", (url) => {
    // A query string não faz parte do caminho: "Tarefas" é
    // `/activities?tipo=task`, o mesmo destino de Atividades com um filtro
    // pré-selecionado.
    const caminho = url.split("?")[0];
    // Rota aninhada aparece no App como caminho relativo: /marketing/visao-geral
    // está declarada como <Route path="visao-geral"> dentro de /marketing.
    const existe = ROTAS.has(caminho) || ROTAS.has(caminho.split("/").pop()!);
    expect(existe, `${url} não está no roteador`).toBe(true);
  });

  /**
   * `/tasks` era uma tela inteira e virou redirecionamento. A rota TEM de
   * continuar existindo: quem tem o link salvo ou nos favoritos precisa chegar
   * ao mesmo lugar.
   */
  it("o caminho antigo de Tarefas continua atendendo", () => {
    expect(APP).toContain('<Route path="/tasks"');
    expect(APP).toMatch(/path="\/tasks" element=\{<Navigate to="\/activities\?tipo=task" replace \/>\}/);
  });

  /**
   * ATENDIMENTO ERA TRÊS DESTINOS: WhatsApp, Instagram e E-mail.
   *
   * Quem atende tinha de adivinhar em qual das três telas a conversa estava, e
   * a mesma pessoa escrevendo por dois canais virava dois atendimentos que não
   * sabiam um do outro. Viraram uma tela com filtro de canal.
   *
   * As duas rotas de canal TÊM de continuar atendendo, com o filtro já
   * aplicado: é o mesmo critério de `/tasks` e `/leads`.
   */
  it("as rotas de canal redirecionam para a tela única", () => {
    // `LegacyChannelRedirect` aplica `?canal=` POR CIMA da query original (e
    // usa replace): `/conversations?thread=…` chega à mesma conversa. O
    // comportamento está coberto em navigation/estrutura-e-aliases.test.tsx.
    expect(APP).toMatch(
      /path="\/conversations" element=\{<LegacyChannelRedirect to="\/atendimento" canal="whatsapp" \/>\}/,
    );
    expect(APP).toMatch(
      /path="\/instagram" element=\{<LegacyChannelRedirect to="\/atendimento" canal="instagram" \/>\}/,
    );
  });

  /**
   * `/inbox` NÃO virou redirecionamento, e é decisão: ela é a caixa de e-mail
   * completa -- pastas do Gmail, rótulos, spam, lixeira, adiar e anexos. Nada
   * disso cabe numa lista de conversas, e redirecionar apagaria a tela inteira.
   * Ela só saiu do MENU; o cabeçalho de Atendimento leva até lá.
   */
  it("a caixa de e-mail completa continua sendo uma tela, fora do menu", () => {
    expect(APP).toMatch(/path="\/inbox" element=\{<SuspenseRoute><Inbox \/><\/SuspenseRoute>\}/);
    const destinos = NAV_GRUPOS.flatMap((g) => g.items.map((i) => i.url));
    expect(destinos).not.toContain("/inbox");
    expect(readFileSync("src/pages/Atendimento.tsx", "utf8")).toContain("/inbox");
  });

  it("nenhum destino é a raiz", () => {
    // `/` é o Login. Menu de navegação de app autenticado nunca deve apontar
    // para lá -- quem quer sair usa o botão de sair.
    expect(destinos).not.toContain("/");
  });
});

describe("o celular alcança tudo o que a lateral alcança", () => {
  /**
   * Este é o teste que faltava. Enquanto as listas eram duas, nada comparava
   * uma com a outra, e a diferença cresceu até 13.
   */
  it.each([true, false])("admin=%s: nenhum destino fica de fora", (isAdmin) => {
    // `MENU_DA_CONTA` conta como "alcançável no computador": vive no rodapé da
    // lateral. No celular não há rodapé, então ele precisa aparecer no menu
    // "Mais" -- e sem incluí-lo aqui, as cinco telas de configuração sumiriam
    // do celular sem nada acusar.
    const naLateral = [...NAV_GRUPOS, { label: "Conta", items: MENU_DA_CONTA }].flatMap((g) =>
      g.items.filter((i) => isAdmin || !i.adminOnly).map((i) => i.url),
    );
    const noCelular = new Set([
      ...ABAS_CELULAR.map((i) => i.url),
      ...gruposDoMenuMais(isAdmin, true).flatMap((g) => g.items.map((i) => i.url)),
    ]);
    const faltando = naLateral.filter((u) => !noCelular.has(u));
    expect(faltando, `inalcançável no celular: ${faltando.join(", ")}`).toEqual([]);
  });

  it("o agente só entra no menu, na busca e nas Configurações de quem tem a IA no plano", () => {
    const menu = (temIa: boolean) => [...gruposDoMenuMais(true, temIa).flatMap((g) => g.items.map((i) => i.url)), ...getListaDaLateral(true, temIa).flatMap((b) => b.itens.map((i) => i.item.path)), ...gruposVisiveis(true, temIa).flatMap((g) => g.secoes.map((s) => s.aba ?? ""))];
    expect(menu(false).filter((x) => /agente/.test(x))).toEqual([]);
    expect(menu(true).filter((x) => /agente/.test(x))).toEqual(["/agente", "/agente", "agente"]);
    expect(gruposVisiveis(false, true).flatMap((g) => g.secoes).some((s) => s.aba === "agente")).toBe(false);
  });

  it("as quatro abas fixas cabem na barra", () => {
    // Cinco elementos na barra: quatro abas mais o botão "Mais". Uma sexta não
    // cabe na largura de um celular.
    expect(ABAS_CELULAR).toHaveLength(4);
  });

  it("o menu Mais não repete o que já está nas abas", () => {
    const abas = new Set(ABAS_CELULAR.map((i) => i.url));
    const mais = gruposDoMenuMais(true).flatMap((g) => g.items.map((i) => i.url));
    expect(mais.filter((u) => abas.has(u))).toEqual([]);
  });

  it("quem não é admin não vê item de admin", () => {
    const mais = gruposDoMenuMais(false).flatMap((g) => g.items);
    expect(mais.filter((i) => i.adminOnly)).toEqual([]);
  });
});

describe("os rótulos não se repetem", () => {
  /**
   * "Principal" era renderizado DUAS vezes seguidas na lateral: uma vez cravado
   * no topo, para Leads e Em Risco, e outra vindo da lista de grupos.
   */
  it("cada grupo tem rótulo único", () => {
    const rotulos = NAV_GRUPOS.map((g) => g.label);
    expect(new Set(rotulos).size).toBe(rotulos.length);
  });

  it("a lateral não crava nenhum rótulo fora da lista", () => {
    const src = readFileSync("src/components/layout/AppSidebar.tsx", "utf8");
    // O bloco cravado tinha o texto "Principal" solto no JSX.
    expect(src).not.toMatch(/>\s*Principal\s*</);
    expect(src).toContain("getListaDaLateral");
  });

  it("a barra do celular lê a mesma fonte", () => {
    const src = readFileSync("src/components/layout/MobileBottomNav.tsx", "utf8");
    expect(src).toContain('from "./navegacao"');
    // Nenhuma lista própria: era assim que as duas divergiam.
    expect(src).not.toMatch(/const \w+Items = \[/);
  });
});

describe("as rotas que mandam para a raiz querem mesmo o login", () => {
  /**
   * `/` é o Login. Dois lugares mandavam para lá querendo o painel: o botão
   * rotulado "Dashboard" do NotFound, e o fim do wizard de configuração -- que
   * jogava o usuário recém cadastrado de volta na tela de entrada.
   */
  it("NotFound manda para o painel", () => {
    expect(readFileSync("src/pages/NotFound.tsx", "utf8")).toContain('motivo="endereco"');
    expect(readFileSync("src/components/erro/TelaDeErro.tsx", "utf8")).toMatch(/motivo === "endereco" \? \([\s\S]{0,120}<a href="\/dashboard">/);
  });

  /**
   * `/setup` era uma SEGUNDA implementação do wizard de onboarding -- mesmos
   * passos, mesmas edge functions, mas sem ler o que já está configurado e sem
   * gravar progresso. E nada no produto apontava para ela: só se chegava
   * digitando a URL.
   *
   * A rota continua atendendo quem a tenha salvo, agora abrindo o wizard de
   * verdade.
   */
  it("o caminho antigo de configuração abre o wizard real", () => {
    expect(APP).toMatch(/path="\/setup" element=\{<Navigate to="\/dashboard\?configurar=1" replace \/>\}/);
  });

  it("o wizard reabre quando pedido pela URL", () => {
    const modal = readFileSync("src/components/onboarding/OnboardingModal.tsx", "utf8");
    expect(modal).toMatch(/get\("configurar"\) === "1"/);
    // Sem o `&& !pedido`, quem já concluiu o onboarding não conseguiria reabrir.
    expect(modal).toMatch(/onboarding_completed && !pedido/);
  });
});

describe("configuração fica fora da navegação, num destino só", () => {
  it("toda seção tem rota de verdade", () => {
    for (const secao of GRUPOS_DE_SECOES.flatMap((g) => g.secoes)) {
      expect(ROTAS.has(secao.rota), `${secao.rotulo}: ${secao.rota} não está no roteador`).toBe(true);
    }
  });

  it("o menu da conta as monta a partir do catálogo", () => {
    const src = readFileSync("src/components/layout/MenuDaConta.tsx", "utf8");
    expect(src).toContain("itensDaConta(isAdmin");
    expect(src).toContain("DropdownMenu");
  });

  it("não estão duplicadas na navegação principal", () => {
    const naNav = new Set(NAV_GRUPOS.flatMap((g) => g.items.map((i) => i.url)));
    for (const item of MENU_DA_CONTA) expect(naNav.has(item.url), `${item.title} em dois lugares`).toBe(false);
  });

  it("seção de administrador some para quem não é, e a aba proibida cai no próprio perfil", () => {
    const deMembro = gruposVisiveis(false).flatMap((g) => g.secoes);
    expect(deMembro.some((s) => s.admin)).toBe(false);
    expect(secaoAberta("/settings", "pipelines", false).aba).toBe("profile");
    expect(secaoAberta("/settings", "pipelines", true).aba).toBe("pipelines");
  });

  it("o endereço antigo de webhooks abre API e webhooks", () => {
    expect(secaoAberta("/settings/integrations", "webhooks", true).aba).toBe("api");
  });
});

/** Marketing deixou de ser página: é uma aba de Relatórios, e o link antigo continua abrindo. */
describe("Marketing mora em Relatórios", () => {
  it("o endereço antigo leva à aba", () => {
    expect(APP).toContain('<Route path="/marketing/*" element={<Navigate to="/reports?aba=marketing" replace />} />');
  });

  it("não é um segundo destino no menu", () => {
    expect(NAV_GRUPOS.flatMap((g) => g.items.map((i) => i.url)).some((u) => u.startsWith("/marketing"))).toBe(false);
  });

  it("só oferece Google quando há dado dele", () => {
    expect(readFileSync("src/components/reports/MarketingReport.tsx", "utf8")).toContain("data.temGoogle");
  });
});

describe("a estrutura de grupos", () => {
  /**
   * Eram SEIS grupos, e dois deles com um item só — "Atenção" com Leads e
   * "Marketing" com uma página. Um grupo de um item é um cabeçalho gastando
   * uma linha para não agrupar nada.
   *
   * E "Analytics" continha Automações e Lead Scoring, que não são analytics.
   */
  it("sete áreas, nenhuma sem destino", () => {
    expect(NAV_GRUPOS).toHaveLength(7);
    for (const g of NAV_GRUPOS) {
      expect(g.items.length, `grupo "${g.label}" com ${g.items.length} item`).toBeGreaterThan(0);
    }
  });

  it("os nomes dizem o que o grupo tem", () => {
    expect(NAV_GRUPOS.map((g) => g.label)).toEqual([
      "Início", "Agente", "Comunicação", "Atividades", "Negócios", "Clientes", "Análise",
    ]);
  });
});

describe("as barras não mantêm lista própria", () => {
  it.each(["AppHeader", "AppSidebar"])("%s não repete destinos nem aponta para o login", (nome) => {
    const src = readFileSync(`src/components/layout/${nome}.tsx`, "utf8");
    expect(src).not.toMatch(/const routeLabels/);
    expect(src).not.toMatch(/href: "\/"|to="\/"/);
  });
});
