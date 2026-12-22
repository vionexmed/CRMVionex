/**
 * Excluir o negócio, e ver a última nota no card.
 *
 * As duas coisas encostam num defeito já conhecido: `activities.deal_id` foi
 * criado sem cláusula ON DELETE, então vale NO ACTION e o Postgres RECUSA apagar
 * um negócio que tenha histórico. É a mesma família da exclusão de contato, que
 * aparecia como "[object Object]" na tela.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const ler = (p: string) => readFileSync(p, "utf8");
const semComentarios = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");

const api = semComentarios(ler("src/lib/api/deals.ts"));
const tela = semComentarios(ler("src/pages/DealDetail.tsx"));
const historico = semComentarios(ler("src/components/negocios/HistoricoDoNegocio.tsx"));
const kanban = semComentarios(ler("src/components/crm/DealsKanban.tsx"));

describe("excluir negócio conta os vínculos antes", () => {
  it("existe contagem de vínculos", () => {
    expect(api).toContain("contarVinculos:");
    expect(api).toMatch(/\.eq\("deal_id", id\)/);
  });

  /**
   * A ordem é obrigatória: as atividades vão primeiro, senão o Postgres recusa
   * o DELETE do negócio.
   */
  it("apaga as atividades antes do negócio", () => {
    const bloco = api.slice(api.indexOf("delete: async"));
    const iAtividades = bloco.indexOf('from("activities").delete()');
    const iNegocio = bloco.indexOf("TABLES.DEALS).delete()");
    expect(iAtividades).toBeGreaterThan(-1);
    expect(iNegocio).toBeGreaterThan(iAtividades);
  });

  /**
   * `comVinculos` apaga histórico. O default TEM de ser não apagar: um chamador
   * que esqueça o parâmetro não pode destruir atividades por omissão.
   */
  it("não apaga vínculos por omissão", () => {
    expect(api).toMatch(/delete: async \(id: string, comVinculos = false\)/);
  });

  it("a tela mostra o erro real, não [object Object]", () => {
    expect(tela).toContain('erro: "Não foi possível excluir o negócio"');
    expect(semComentarios(ler("src/hooks/useAcao.ts"))).toContain("mensagemErro(");
    expect(tela).not.toContain("e instanceof Error ? e.message : String(e)");
  });

  /**
   * Sempre confirma: não há como desfazer. As atividades só vão junto quando existem, e a
   * decisão de levá-las é explícita.
   */
  it("conta antes de perguntar, e só leva as atividades quando há", () => {
    expect(tela).toContain("setExclusao(await dealsApi.contarVinculos(deal.id))");
    expect(tela).toContain("comVinculos: exclusao!.atividades > 0");
    expect(tela).toContain("<ConfirmarExclusao aberto={!!exclusao}");
  });

  it("a confirmação diz quantas atividades vão embora", () => {
    expect(tela).toContain("${exclusao.atividades} atividades");
  });

  it("depois de excluir, sai da página do negócio que não existe mais", () => {
    const bloco = tela.slice(tela.indexOf("const confirmarExclusao"));
    expect(bloco.slice(0, 600)).toContain("navigate(voltarPara, { replace: true })");
  });

  /**
   * Excluir também para negócio fechado: é justamente o duplicado ou o de teste
   * que se quer tirar do caminho, e esses costumam estar marcados como ganho ou
   * perdido.
   */
  it("o botão não depende de o negócio estar aberto", () => {
    const item = tela.split("\n").find((l) => l.includes("onSelect={pedirExclusao}"))!;
    expect(item).toMatch(/^\s*<DropdownMenuItem onSelect=\{pedirExclusao\}/);
  });
});

/**
 * A LISTAGEM AINDA EMBUTE AS ATIVIDADES -- e hoje ninguém lê.
 *
 * O card do quadro mostrava última interação, próxima ação e todas as notas.
 * Essas três linhas saíram quando o card passou a seguir a referência, que tem
 * quatro linhas e para. O embed continua em `dealsApi.list`: tirá-lo arrasta a
 * invalidação de cache entre negócios e atividades (ver useActivities.ts), que
 * é outra mudança.
 *
 * Os testes abaixo guardam o EMBED, não mais o que o card faz com ele. Se
 * alguém for remover o embed, é aqui que a decisão está escrita.
 */
describe("a listagem embute as atividades", () => {
  it("o embed existe", () => {
    expect(api).toContain("atividades:activities!activities_deal_id_fkey");
  });

  /**
   * O filtro `.eq("notas.type","note")` saiu, e essa é a correção: ligação,
   * reunião e e-mail ficavam de fora, quando são justamente o que responde
   * "o que aconteceu com esse cliente".
   */
  it("não filtra por tipo", () => {
    expect(api).not.toMatch(/\.eq\("(notas|atividades)\.type"/);
  });

  it("traz os campos que distinguem feito de agendado", () => {
    for (const campo of ["type", "due_date", "completed_at"]) {
      expect(api).toContain(campo);
    }
  });
});

/**
 * O CARD DO QUADRO, no desenho da referência.
 *
 * Quatro linhas e para: título com caixa de seleção, subtítulo, `valor · data`,
 * divisória e quatro botões redondos.
 */
describe("o card do quadro segue a referência", () => {
  it("o valor fica na terceira linha, não no rodapé", () => {
    // Ele terminava depois das notas, então em cards de alturas diferentes o
    // número aparecia em alturas diferentes -- comparar dois negócios da mesma
    // coluna exigia procurar.
    const i = kanban.indexOf("const DealCard");
    const card = kanban.slice(i, kanban.indexOf("const StageColumn") + 1 || undefined);
    // Inteira ou com centavos: o que importa é a POSIÇÃO do valor.
    const valor = card.search(/formatarMoeda(Inteira)?\(/);
    expect(valor).toBeGreaterThan(-1);
    // A linha de baixo é a da próxima atividade (o padrão da plataforma tirou
    // a divisória do card; a ordem é o que este teste protege).
    expect(valor).toBeLessThan(card.indexOf("rotuloDaProxima("));
  });

  /** A referência escreve o valor na mesma fonte do resto; `num` é a mono. */
  it("o valor não usa a fonte mono", () => {
    expect(kanban).not.toMatch(/className="num[^"]*"[^>]*>\s*\{formatarMoeda/);
  });

  /**
   * No Visual 01 os quatro botões redondos viraram o menu `…` do card -- a
   * referência não tem fileira de ações. As QUATRO AÇÕES continuam: sumir com
   * elas levaria embora a única porta para editar o negócio pelo quadro.
   */
  it("as quatro ações seguem no menu, e o e-mail apaga sem endereço", () => {
    for (const rotulo of ["Abrir negócio", "Editar", "Escrever e-mail", "Agendar atividade"]) {
      expect(kanban).toContain(rotulo);
    }
    // Sem endereço não há para onde mandar; sem compositor não há como mandar.
    expect(kanban).toContain("disabled={!email || !onComposeEmail}");
  });

  /**
   * O ENVELOPE ABRE O COMPOSITOR DO CRM, e nunca um `mailto:`.
   *
   * O `mailto:` jogava a pessoa para fora: a mensagem saía pelo cliente de
   * e-mail do sistema, sem passar pela conta conectada, sem assinatura e sem
   * virar histórico. Quem abrisse o negócio depois não veria e-mail nenhum --
   * e não veria porque, do ponto de vista do CRM, nenhum foi enviado.
   *
   * A regressão é silenciosa nos dois sentidos: o `mailto:` FUNCIONA (abre o
   * Mail e a pessoa manda), e o histórico faltando só aparece semanas depois,
   * quando alguém procura a conversa.
   */
  it("o envelope não volta a ser mailto:", () => {
    expect(kanban).not.toContain("mailto:");
    expect(kanban).toContain("onSelect={() => onComposeEmail?.(deal)}");
  });

  it("a página abre o compositor amarrado ao negócio", () => {
    const deals = semComentarios(ler("src/pages/Deals.tsx"));
    expect(deals).toContain("<EmailComposeModal");
    expect(deals).toContain("onComposeEmail={escreverEmail}");
    // Endereço, contato E negócio -- é o `defaultDealId` que faz o envio virar
    // histórico DESTE negócio, e não mensagem solta.
    expect(deals).toContain("defaultDealId={negocioParaEmail?.id}");
    expect(deals).toMatch(/defaultContactId=\{negocioParaEmail\?\.contact_id/);
    /** `memo` no card: arrow inline aqui renderizaria os 861 cards a cada movimento. */
    expect(deals).toContain("const escreverEmail = useCallback(");
  });

  /**
   * O teste que importa nesta leva. A caixa de seleção alimenta a MESMA seleção
   * da visão de lista, e a barra de ações em lote aparece nas duas -- senão
   * marcar no quadro não levaria a ação nenhuma, que é o controle morto que o
   * resto deste arquivo evita.
   */
  it("a caixa de seleção leva à ação em lote", () => {
    expect(kanban).toContain("onAlternarSelecao");
    const deals = semComentarios(ler("src/pages/Deals.tsx"));
    expect(deals).toContain("selectedDeals={selectedDeals}");
    expect(deals).toContain("onSelectionChange={setSelectedDeals}");
    // A barra existe no quadro, e não só dentro de DealsList.
    expect(deals).toMatch(/viewMode === "kanban" && selectedDeals\.size > 0/);
    expect(deals).toContain("<BarraDeSelecao");
  });

  /** Sem as duas props a caixa não aparece: não há barra para receber o clique. */
  it("sem barra, sem caixa", () => {
    expect(kanban).toContain("onAlternarSelecao={onSelectionChange ? alternarSelecao : undefined}");
  });

  it("a largura do clone acompanha a da coluna", () => {
    // Já esteve dessincronizado: o clone tinha w-[220px] fixo enquanto a coluna
    // ia a sm:w-[240px]. Lê as larguras DA COLUNA e exige as mesmas no clone,
    // em vez de cravar números que o próximo ajuste de layout mudaria.
    // A coluna tem largura única desde o Visual 01 (as faixas em seta se
    // encaixam pela largura), então basta uma.
    const coluna = kanban.slice(kanban.indexOf("function StageColumn"), kanban.indexOf("function WonLostDropZone"));
    const larguras = coluna.match(/(?:sm:)?w-\[\d+px\]/g) ?? [];
    expect(larguras.length).toBeGreaterThanOrEqual(1);
    const clone = kanban.slice(kanban.indexOf("<DragOverlay>"), kanban.indexOf("</DragOverlay>"));
    for (const w of larguras) expect(clone).toContain(w);
  });
});

describe("registrar atividade grava quando aconteceu", () => {
  /**
   * Era o defeito de baixo, e o mais sério: o formulário de registro não tem
   * campo de prazo -- é um log do que aconteceu -- e não gravava completed_at.
   * Resultado: a ligação registrada não contava em "Abordagens realizadas", e a
   * tela de Atividades a mostrava pendente para sempre.
   */
  const telas = [
    ["HistoricoDoNegocio", historico],
    ["ContactDrawer", semComentarios(ler("src/components/crm/ContactDrawer.tsx"))],
  ] as const;

  it.each(telas)("%s grava completed_at", (_nome, src) => {
    // `(!comPrazo && )?`: no negócio, preencher "Quando" torna o item agendamento.
    expect(src).toMatch(/completed_at: (!comPrazo && )?ATIVIDADE_JA_ACONTECEU\.includes\(activityForm\.type\)/);
  });

  it("tarefa fica pendente: é o que falta fazer", () => {
    const tipos = ler("src/lib/atividade-tipos.ts");
    /*
      Por CONTEÚDO, e não pela lista exata.
      A versão anterior casava `["note", "call", "email", "meeting"]` inteiro, e
      reprovou quando o tipo `orcamento` entrou -- sem que a intenção mudasse:
      `task` continua sendo a única exceção. Teste que reprova por acréscimo
      legítimo é teste que alguém desliga.
    */
    const lista = tipos.match(/ATIVIDADE_JA_ACONTECEU[^=]*=\s*\[([^\]]*)\]/)?.[1] ?? "";
    for (const t of ["note", "call", "email", "meeting"]) {
      expect(lista, `${t} deveria contar como já acontecido`).toContain(`"${t}"`);
    }
    expect(lista, "tarefa é o que FALTA fazer").not.toContain('"task"');
  });
});

describe("mexer em atividade atualiza o card", () => {
  /**
   * A listagem de negócios embute as atividades. Invalidando só ["activities"],
   * criar uma nota não atualizava o card -- e a pessoa achava que o registro não
   * tinha funcionado.
   */
  it("invalidar atividade invalida negócios também", () => {
    const hook = semComentarios(ler("src/hooks/queries/useActivities.ts"));
    expect(hook).toContain("invalidarAtividadeENegocios");
    expect(hook).toMatch(/queryKey: \["deals"\]/);
  });
});

/**
 * OS MAPAS COBREM EXATAMENTE O ENUM — e o TypeScript NÃO garante isso.
 *
 * Descobri por acidente ao acrescentar o tipo `orcamento`: pus uma chave
 * `chave_inexistente` num `Record<ActivityType, …>` e o `tsc` compilou sem
 * reclamar. `strict: false` no tsconfig desliga a checagem de propriedade
 * excedente, então os quatro mapas aceitam chave que não existe no enum e
 * ignoram chave que falta.
 *
 * As duas falhas são silenciosas e de sintomas opostos: chave a mais é código
 * morto que ninguém acha, e chave a MENOS faz `ATIVIDADE_ICONE[tipo]` devolver
 * `undefined` -- que em JSX vira `<undefined />` e derruba a tela inteira, na
 * primeira atividade daquele tipo.
 */
describe("os mapas de atividade cobrem o enum inteiro", () => {
  const TIPOS = readFileSync("src/lib/atividade-tipos.ts", "utf8");
  const GERADO = readFileSync("src/integrations/supabase/types.ts", "utf8");

  /**
   * Os valores do enum, lidos da lista `Constants` do arquivo gerado.
   *
   * NÃO da declaração de tipo: o gerador quebra a união em várias linhas
   * quando ela cresce -- `activity_type:\n | "call"\n | "email"` -- e a
   * primeira versão desta leitura, que esperava uma linha só, parou de casar
   * assim que o sexto valor entrou. `Constants` é um array literal e continua
   * numa linha.
   *
   * O teste "o enum foi lido" existe por causa disso: sem ele, a regex quebrada
   * devolveria lista vazia e as comparações abaixo passariam por vacuidade.
   */
  const doEnum = (GERADO.match(/activity_type: \[([^\]]*)\]/)?.[1] ?? "")
    .split(",")
    .map((v) => v.trim().replace(/"/g, ""))
    .filter(Boolean);

  const chavesDe = (mapa: string) => {
    const bloco = TIPOS.match(new RegExp(`${mapa}[^{]*\\{([\\s\\S]*?)\\n\\};`))?.[1] ?? "";
    return [...bloco.matchAll(/^\s{2}([a-z_]+):/gm)].map((m) => m[1]);
  };

  it("o enum foi lido", () => {
    // Se a regex parar de casar, os testes abaixo passariam por vacuidade.
    expect(doEnum.length).toBeGreaterThanOrEqual(5);
    expect(doEnum).toContain("orcamento");
  });

  it.each(["ATIVIDADE_ICONE", "ATIVIDADE_ROTULO"])(
    "%s tem exatamente as chaves do enum",
    (mapa) => {
      expect([...chavesDe(mapa)].sort()).toEqual([...doEnum].sort());
    },
  );

  /** Aqui é subconjunto, não igualdade: `task` fica fora de propósito. */
  it("ATIVIDADE_JA_ACONTECEU só cita tipo que existe", () => {
    const lista = TIPOS.match(/ATIVIDADE_JA_ACONTECEU[^=]*=\s*\[([^\]]*)\]/)?.[1] ?? "";
    const citados = [...lista.matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    expect(citados.length).toBeGreaterThan(0);
    for (const t of citados) expect(doEnum, `${t} não está no enum`).toContain(t);
  });
});

/**
 * NENHUM FORMULÁRIO OFERECE "orçamento" PARA REGISTRO À MÃO.
 *
 * Quem grava esse tipo é o sistema, quando o cliente vê ou decide no link
 * público. Oferecê-lo num seletor de "registrar atividade" deixaria a ficha do
 * contato com dois "Orçamento aprovado" -- um real, com a hora em que o cliente
 * clicou, e um digitado por alguém que quis anotar o mesmo fato.
 *
 * A regressão é fácil: basta um seletor novo usar `ATIVIDADE_TIPOS` em vez de
 * `ATIVIDADE_TIPOS_MANUAIS`. Os dois nomes existem exatamente para essa escolha
 * ser explícita.
 */
describe("orçamento não se registra à mão", () => {
  const TIPOS = readFileSync("src/lib/atividade-tipos.ts", "utf8");

  it("as duas listas são de fato diferentes", () => {
    // Enquanto `MANUAIS` era um alias de `TIPOS`, escolher entre as duas não
    // mudava nada — e o nome prometia uma proteção que não existia.
    expect(TIPOS).toContain('ATIVIDADE_TIPOS.filter(');
    expect(TIPOS).toMatch(/\(t\) => t !== "orcamento"/);
  });

  it.each([
    "src/components/atividades/FormularioDeAtividade.tsx",
    "src/components/negocios/HistoricoDoNegocio.tsx",
    "src/components/crm/ContactDrawer.tsx",
  ])("%s registra a partir de ATIVIDADE_TIPOS_MANUAIS", (arquivo) => {
    const src = semComentarios(ler(arquivo));
    expect(src).toContain("ATIVIDADE_TIPOS_MANUAIS");
    // A lista cravada some junto: era a cópia que divergia em "Email" sem
    // hífen, enquanto o resto do CRM escreve "E-mail".
    expect(src).not.toMatch(/<SelectItem value="note">Nota<\/SelectItem>/);
  });
});

describe("o mapa de tipos de atividade tem um dono só", () => {
  /**
   * Estava em seis cópias, com divergências reais: `meeting` usava CalendarDays
   * em duas telas e Calendar em outras duas, e o rótulo era "Email" aqui e
   * "E-mail" em dashboard/canais.ts.
   */
  const consumidores = [
    "src/components/negocios/HistoricoDoNegocio.tsx",
    "src/components/atividades/FormularioDeAtividade.tsx",
    "src/components/crm/ContactDrawer.tsx",
  ];

  it.each(consumidores)("%s importa do módulo compartilhado", (arq) => {
    expect(ler(arq)).toContain('from "@/lib/atividade-tipos"');
  });

  it.each(consumidores)("%s não declara o próprio mapa", (arq) => {
    const src = semComentarios(ler(arq));
    expect(src).not.toMatch(/call: Phone, email: Mail/);
  });
});
