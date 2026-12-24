/**
 * O que cada consulta devolveria numa empresa em pleno uso, para a página ser ENSAIADA antes de os
 * dados chegarem (`Ensaio.tsx`). Nada disto aparece: vira barra, e o que conta é o formato (quantas
 * linhas cabem, o que cada cartão tem) e o tamanho aproximado dos textos.
 *
 * Consulta nova numa página pede uma linha aqui. `ensaio.test.tsx` acusa a que faltar.
 */
import { empresaVazia } from "@/lib/empresa-documento";
import { chaveDoDia } from "@/lib/formato";
import { SEM_MARCA } from "@/lib/marca-da-empresa";

type Chave = readonly unknown[];
type Linha = Record<string, unknown>;

const DIA = 86_400_000;
/** Etapas e equipe costumam já estar em cache: com os ids de verdade, os negócios caem nas colunas da empresa. */
let deVerdade: Partial<Record<string, string[]>> = {};
const id = (tipo: string, i: number) => { const ids = deVerdade[tipo]; return ids?.length ? ids[i % ids.length] : `amostra-${tipo}-${i}`; };
const ha = (dias: number, horas = 0) => new Date(Date.now() - dias * DIA - horas * 3_600_000).toISOString();
const dia = (daqui: number) => chaveDoDia(new Date(Date.now() + daqui * DIA));
const lista = <T,>(n: number, fn: (i: number) => T) => Array.from({ length: n }, (_, i) => fn(i));
const da = <T,>(opcoes: readonly T[], i: number) => opcoes[i % opcoes.length];
/** O bastante para encher a tela, seja qual for a altura dela. */
const daTela = () => Math.min(30, Math.max(8, Math.ceil(window.innerHeight / 44)));

const NOMES = [["Ana Beatriz", "Souza"], ["Carlos", "Lima"], ["Fernanda", "Oliveira"], ["João Pedro", "Martins"], ["Marina", "Prado"], ["Rafael", "Albuquerque"], ["Bruna", "Reis"], ["Gustavo", "Nogueira"]] as const;
const EMPRESAS = ["Horizonte Comércio", "Grupo Aurora", "Norte Sul Serviços", "Lumen", "Casa Primavera", "Vetor Engenharia"];
const TITULOS = ["Proposta anual", "Renovação de contrato", "Projeto de expansão", "Compra inicial", "Plano da equipe"];
const TAREFAS = ["Ligar para confirmar a proposta", "Enviar material", "Reunião de apresentação", "Retomar a conversa"];
const VALORES = [71_342, 16_755, 8_719, 42_300, 128_000, 23_450];
const PESSOAS = 3;
const ETAPAS = ["Novo lead", "Qualificado", "Proposta", "Negociação", "Fechamento"];

const quantasEtapas = () => deVerdade.etapa?.length || ETAPAS.length;
const idsDe = (dados: unknown, campo = "id") => (Array.isArray(dados) ? [...new Set(dados.map((d: Record<string, string>) => d[campo]))] : undefined);

const org = (chave: Chave) => (typeof chave[1] === "string" ? chave[1] : "amostra");
const pessoa = (i: number): Linha => ({
  id: id("pessoa", i % PESSOAS), name: da(NOMES, i % PESSOAS + 2).join(" "), email: "pessoa@empresa.com", avatar_url: null, title: "Consultor", onboarding_completed: true, created_at: ha(200),
});
const empresa = (i: number, o = ""): Linha => ({
  id: id("empresa", i), org_id: o, name: da(EMPRESAS, i), domain: "empresa.com.br", website: null, industry: "Serviços", size: "51-200", revenue: 1_446_186, linkedin_url: null, owner_id: id("pessoa", i % PESSOAS), created_at: ha(30 + i), updated_at: ha(i),
});
const contato = (i: number, o = ""): Linha => ({
  id: id("contato", i), org_id: o, first_name: da(NOMES, i)[0], last_name: da(NOMES, i)[1], email: "contato@empresa.com.br", phone: "+5511980022212", company_id: id("empresa", i % 6), owner_id: id("pessoa", i % PESSOAS),
  title: "Diretor comercial", lead_score: 40 + i, lifecycle_stage: da(["lead", "contacted", "qualified", "opportunity"], i), lifecycle_changed_at: ha(i), status: "lead", metadata: { source: "website", cidade: "São Paulo" },
  created_at: ha(i + 1), updated_at: ha(i), ultimo_contato: ha(i, 2), tag_ids: [], avatar_url: null, instagram_username: null, linkedin_url: null, qualified_at: null, disqualified_at: null,
});
const atividade = (i: number, o = ""): Linha => ({
  id: id("atividade", i), org_id: o, type: da(["call", "task", "meeting", "email"], i), title: da(TAREFAS, i), body: "Combinar os próximos passos", due_date: ha(i / 3 - 1, 1), completed_at: null, contact_id: id("contato", i), deal_id: id("negocio", i),
  company_id: id("empresa", i % 6), user_id: id("pessoa", i % PESSOAS), created_at: ha(i + 2),
  contact: { first_name: da(NOMES, i)[0], last_name: da(NOMES, i)[1] }, deal: { title: da(TITULOS, i) }, company: { name: da(EMPRESAS, i) },
});
const negocio = (i: number, o = ""): Linha => ({
  id: id("negocio", i), org_id: o, title: `${da(TITULOS, i)}, ${da(NOMES, i)[0]}`, contact_id: id("contato", i), company_id: id("empresa", i % 6), stage_id: id("etapa", i % quantasEtapas()), status: "open", value: da(VALORES, i), currency: "BRL",
  owner_id: id("pessoa", i % PESSOAS), probability: 40, close_date: dia(2 + i * 4), created_at: ha(20 + i), updated_at: ha(i), etapa_desde: ha(3 + i), temperatura: "morno", qualification: {}, qualification_score: 0, loss_reason: null, loss_reason_id: null,
  contact: contato(i, o), company: empresa(i % 6, o), owner: pessoa(i), atividades: [atividade(i, o)],
});
const fechado = (i: number, o = ""): Linha => ({ ...negocio(i, o), id: id("fechado", i), status: i % 3 === 2 ? "lost" : "won", close_date: dia(-i * 9), stage_id: id("etapa", 4), probability: null });
const etapa = (i: number, o = ""): Linha => ({ id: id("etapa", i), org_id: o, pipeline_id: id("funil", 0), name: ETAPAS[i], order: i, color: "#64748b", win_probability: 10 + i * 20, created_at: ha(200) });
const item = (i: number): Linha => ({ id: id("item", i), produto_id: null, nome: da(TITULOS, i), descricao: null, unidade: "un", preco_unit: da(VALORES, i), quantidade: 1, desconto: 0, ordem: i, tipo: "incluido", escolhido: true });
const orcamento = (i: number, o = ""): Linha => ({
  id: id("orcamento", i), org_id: o, numero: 100 + i, titulo: `${da(TITULOS, i)}, ${da(NOMES, i)[0]}`, deal_id: id("negocio", i), contact_id: id("contato", i), company_id: id("empresa", i % 6), owner_id: id("pessoa", i % PESSOAS), moeda: "BRL",
  status: da(["enviado", "aprovado", "rascunho", "enviado"], i), desconto: 0, token: "amostra", valido_ate: dia(9), enviado_em: ha(4), visto_em: ha(2), visualizacoes: 1, ultima_visualizacao_em: ha(1), decidido_em: null, decidido_por: null, motivo_recusa: null,
  observacoes: null, condicoes: null, mensagem: null, pedir_assinatura: false, pagamento: {}, resposta: null, pergunta_em: null, revisao: 1, created_at: ha(5 + i), updated_at: ha(i), contact: contato(i, o), company: empresa(i % 6, o), itens: [item(i)],
});
const mensagem = (i: number, conversa: number): Linha => ({
  id: id(`mensagem-${conversa}`, i), canal: conversa % 3 === 2 ? "instagram" : "whatsapp", contact_id: id("contato", conversa), deal_id: null, direction: i % 2 ? "outbound" : "inbound", identidade: `55119800${10_000 + conversa}`,
  texto: "Olá! Gostaria de saber mais sobre a proposta", message_type: "text", status: "delivered", created_at: ha(conversa, 5 - i), lido: true, user_id: null, automatica: null,
});
const doAtendimento = (i: number): Linha => ({ id: id("contato", i), nome: da(NOMES, i).join(" "), email: "contato@empresa.com.br", phone: "+5511980022212", instagram_username: null, owner_id: id("pessoa", i % PESSOAS) });
const mensagens = (n: number) => lista(n, (c) => [mensagem(0, c), mensagem(1, c)]).flat();
const caixaDeEmail = (chave: Chave, eu: string): Linha => ({
  id: id("caixa", 0), org_id: org(chave), user_id: eu, provider: "gmail", email_address: "pessoa@empresa.com", email: "pessoa@empresa.com", from_email: "pessoa@empresa.com", from_name: "Pessoa", signature_html: null, is_active: true, status: "active", connected_at: ha(60), last_synced_at: ha(0), created_at: ha(60),
});
const email = (i: number, chave: Chave): Linha => ({
  id: id("email", i), org_id: org(chave), user_id: id("pessoa", 0), contact_id: id("contato", i), deal_id: null, company_id: null, connection_id: id("caixa", 0), direction: "inbound", subject: da(TITULOS, i), body_html: null, from_email: "contato@empresa.com.br", to_emails: ["pessoa@empresa.com"], cc_emails: [], bcc_emails: [],
  status: "received", is_read: i > 2, is_spam: false, is_trashed: false, is_archived: false, is_starred: false, labels: [], gmail_labels: ["INBOX"], attachments: [], thread_id: `t${i}`, message_id: `m${i}`, sent_at: ha(i / 2), created_at: ha(i / 2), open_count: 0, click_count: 0, snoozed_until: null, synced_from: "pessoa@empresa.com", importance: null, provider: "gmail",
});
const produto = (i: number, o = ""): Linha => ({
  id: id("produto", i), org_id: o, nome: da(TITULOS, i), preco: da(VALORES, i), categoria: da(["Serviços", "Produtos"], i), moeda: "BRL", unidade: "un", modalidade: "venda", tipo_cobranca: "unico", ativo: true, descricao: "Tudo o que está incluído, em uma linha", sku: `COD-${i}`, foto_url: null, rotulo_clientes: null, created_at: ha(90), updated_at: ha(3),
});

const serie = (nome: "atual" | "antes") => lista(nome === "atual" ? new Date().getDate() : 31, (i) => {
  const quando = new Date();
  const d = new Date(quando.getFullYear(), quando.getMonth() - (nome === "antes" ? 1 : 0), i + 1);
  const v = 6 + ((i * 7) % 9);
  return { dia: chaveDoDia(d), leads: v, abordagens: v * 2, respostas: v, reunioes: i % 3, vendas: i % 2, conversas: v, oportunidades: i % 4 };
});
const numero = (value: number) => ({ value, previous: Math.round(value * 0.8) });
const METRICAS = ["leadsRecebidos", "abordagens", "taxaEntrega", "taxaResposta", "conversasIniciadas", "reunioes", "oportunidades", "vendasSdr", "tempoRespostaMin", "aguardandoHumano", "leadsWhatsapp"];
const investido = (n: number) => lista(n, (i) => 300 + ((i * 53) % 240));

function doInicio(assunto: unknown, o: string) {
  switch (assunto) {
    case "vendas": return { abertos: lista(18, (i) => negocio(i, o)), fechados: lista(30, (i) => fechado(i, o)) };
    case "preparo": return { contatos: true, negocios: true, email: true, equipe: true, whatsapp: true };
    case "novos": return lista(6, (i) => ({ id: id("contato", i), nome: da(NOMES, i).join(" "), desde: ha(i + 1), empresa: da(EMPRESAS, i) }));
    case "parados": return 4;
  }
}

type Fora = { emCache: (chave: Chave) => unknown; eu: string; /** Esta consulta já foi respondida uma vez neste aparelho. */ jaVista: (chave: Chave) => boolean };

const GATILHOS = ["comentario", "direct", "story_mencao", "story_resposta"];
const fluxoDoInstagram = (i: number): Linha => {
  const gatilho = { tipo: da(GATILHOS, i), palavras: i % 2 ? "" : "quero, link, preço", publicacoes: [] as string[], respostas: [] as string[] };
  const bloco = (nome: string, tipo: string, x: number): Linha => ({ id: nome, tipo, x, y: 0, titulo: "", texto: "Mensagem de exemplo", partes: [], opcoes: false, caminhos: [], guardar: "", espera: 0, condicao: "aberto", acao: "tag", valor: "", equipe: "" });
  return { id: id("fluxo", i), nome: da(["Comentou, recebe o link", "Menu no direct", "Agradecer a marcação", "Respondeu ao story"], i), ligado: i < 2, ultimo_erro: null, gatilho, fluxo: { gatilho, blocos: [bloco("inicio", "inicio", 0), bloco("pessoa", "equipe", 340)], ligacoes: [{ de: "inicio", saida: "seguir", para: "pessoa" }] } };
};

const clienteDaPlataforma = (i: number): Linha => ({
  id: id("cliente", i), nome: da(EMPRESAS, i), criada_em: ha(4 + i * 9), dono_nome: da(NOMES, i).join(" "), dono_email: "pessoa@empresa.com.br", pessoas: 2 + (i % 5), ultimo_acesso: ha(i / 2, 1),
  contatos: 1_240 - i * 80, negocios: 90 - i * 4, mensagens: 2_310 - i * 150, conexoes: ["whatsapp"], bloqueada: false, recado: null, desligados: [], ia: i % 2 === 0, limite_sugestoes: 1000, limite_agente: 300, usou_sugestoes: 120, usou_agente: 30,
  cadastro: { marca: SEM_MARCA, moeda: "BRL", perfil: { ramo: "Agência e marketing", equipe: "6 a 15", canais: ["WhatsApp"], anotados: "Planilha", dor: "Cliente esquecido", whatsapp: "+5511987654321" }, documento: empresaVazia() }, origem: i % 3 ? { utm_source: "meta", utm_medium: "cpc", utm_campaign: "Campanha de janeiro" } : undefined,
});

/** A resposta de amostra para uma consulta, ou `undefined` quando a página se vira sem ela. */
export function amostraDe(chave: Chave, fora: Fora): unknown {
  const [area, , que, qual] = chave;
  const o = org(chave);
  const etapas = fora.emCache(["pipeline_stages", o]);
  deVerdade = { etapa: idsDe(etapas), pessoa: idsDe(fora.emCache(["members", o])), funil: idsDe(fora.emCache(["pipelines", o])) ?? idsDe(etapas, "pipeline_id") };
  switch (area) {
    case "organizations":
      return que === "meta_mensal" ? { coluna: true, valor: 250_000 } : que === "empresa" ? { nome: "Empresa", empresa: { razao_social: "", cnpj: "", endereco: "", telefone: "", email: "", site: "" } } : { nome: "Empresa", settings: {} };
    case "telefone": return null;
    case "ia-ligada": return true;
    case "acesso": return fora.emCache(chave) ?? { bloqueada: false, recado: null, desligados: [], plataforma: false };
    case "plataforma": return que === "banco" ? 120_000_000 : que === "empresa" || que === "medicao" ? undefined : lista(12, clienteDaPlataforma);
    case "members": return lista(PESSOAS, pessoa);
    case "pipelines":
      if (que === "codigos") return [];
      if (que === "edicao") return { pipelines: amostraDe(["pipelines", o], fora), stages: amostraDe(["pipeline_stages", o], fora), lossReasons: amostraDe(["loss-reasons", o], fora) };
      return [{ id: id("funil", 0), org_id: o, name: "Vendas", is_default: true, currency: "BRL", created_at: ha(200) }];
    case "pipeline_stages": return lista(ETAPAS.length, (i) => etapa(i, o));
    case "sdr-metrics":
      if (que === "inicio") return doInicio(qual, o);
      if (que === "atendimento") return qual === "meta" ? null : lista(11, (i) => ({ hora: 8 + i, total: 3 + ((i * 5) % 11) }));
      return { metrics: Object.fromEntries(METRICAS.map((m, i) => [m, numero(m.startsWith("taxa") ? 60 : 84 - i * 6)])), pessoasAbordadas: 96 };
    case "sdr-charts":
      if (chave.length > 3) return serie("antes");
      return {
        serie: serie("atual"), funil: ["Recebidos", "Contatados", "Qualificados", "Vendas"].map((e, i) => ({ etapa: e, ordem: i + 1, total: 84 - i * 22 })),
        canais: ["WhatsApp", "E-mail", "Telefone", "Instagram"].map((canal, i) => ({ canal, total: 31 - i * 6 })), pessoas: lista(PESSOAS, (i) => ({ pessoa: String(pessoa(i).name), leads: 30 - i * 5, abordagens: 90 - i * 12, reunioes: 8 - i, vendas: 4 - i })),
      };
    case "sdr-metric-leads": return lista(8, (i): Linha => ({ id: id("linha", i), autor: null, canal: null, conteudo: null, detalhe: "Negociação", quando: ha(i), respondeu: null, subtitulo: da(NOMES, i)[0], tipo: "deal", titulo: da(TITULOS, i), toques: 1, valor: da(VALORES, i) }));
    case "activities":
      if (typeof que === "string" && que.startsWith("lateral")) return 3;
      if (que === "inicio") return qual === "atrasadas" ? lista(6, (i) => ({ ...atividade(i, o), due_date: ha(i + 1) })) : lista(4, (i) => atividade(i, o));
      return lista(chave[1] === "deal" ? 5 : daTela(), (i) => atividade(i, o));
    case "atendimento": {
      if (typeof que === "string" && que.startsWith("lateral")) return 2;
      if (que === "inicio") return lista(4, (i) => ({ key: `whatsapp:${i}`, canal: "whatsapp", contact_id: id("contato", i), identidade: `55119800${10_000 + i}`, contato: doAtendimento(i), mensagens: [mensagem(0, i)], ultima: mensagem(0, i), naoLidas: 1, aguardando: true }));
      const n = daTela();
      return { mensagens: mensagens(n), contatos: Object.fromEntries(lista(n, (i) => [id("contato", i), doAtendimento(i)])) };
    }
    case "atendimento-canais": return { whatsapp: true, instagram: true, whatsappLivre: true };
    case "atendimento-modelos": return [];
    case "atendente": return que === "instagram" ? true : null;
    case "instagram-fluxos":
      if (que === "resumo") return Object.fromEntries(lista(4, (i) => [id("fluxo", i), { fluxo_id: id("fluxo", i), disparos: 120 - i * 25, responderam: 80 - i * 20, ultimo_em: ha(i) }]));
      if (que === "conta") return { username: "empresa", le_comentarios: true, ultimo_erro: null };
      if (que === "publicacoes") return [];
      return que === "um" ? fluxoDoInstagram(0) : lista(4, fluxoDoInstagram);
    case "contacts": {
      if (que === "detail") return undefined;
      if (que === "ficha-do-atendimento") return { contato: { ...contato(0, o), company: { name: EMPRESAS[0] } }, negocios: [{ ...negocio(0, o), stage: { name: ETAPAS[1] } }], atividades: [atividade(0, o)] };
      if (que === "cidades") return [];
      if (que === "lastActivities") return {};
      if (que === "contagens-das-visoes") return { todos: 64, leads: 22, meus: 19, semResposta: 7 };
      if (que === "proximas-atividades") return new Map(lista(daTela(), (i) => [id("contato", i), { atividade: { titulo: da(TAREFAS, i), vence: new Date(ha(-i)) }, aguardando: false }] as const));
      const pessoas = lista(que === "picker" || que === "unpaged" ? daTela() + 10 : daTela(), (i) => contato(i, o));
      return typeof que === "object" ? { data: pessoas, count: 64 } : pessoas;
    }
    case "origens-de-contato": return [{ origem: "website", contatos: 12 }, { origem: "import", contatos: 40 }];
    case "tags": return [];
    case "companies": return que === "detail" ? undefined : lista(daTela(), (i) => empresa(i, o));
    case "deals":
      if (chave[1] === "detail") return negocio(0);
      if (que === "picker") return lista(daTela(), (i) => negocio(i, o));
      if (que && typeof que === "object" && "page" in que) return { data: lista(daTela(), (i) => negocio(i, o)), count: 38 };
      // O quadro traz todos: um total maior que a lista mostraria o aviso de "só os primeiros".
      return { data: lista(quantasEtapas() * 4, (i) => negocio(i, o)), count: quantasEtapas() * 4 };
    case "campos-personalizados": return [];
    case "loss-reasons": return ["Concorrência", "Preço", "Sem resposta"].map((label, i) => ({ id: id("motivo", i), org_id: o, label, is_active: true, usage_count: 1, created_at: ha(100) }));
    case "relatorios":
      return {
        deals: [...lista(14, (i) => negocio(i, o)), ...lista(16, (i) => ({ ...fechado(i, o), close_date: dia(-(i % Math.max(1, new Date().getDate()))) }))],
        activities: lista(40, (i) => ({ ...atividade(i, o), created_at: ha(i / 2), completed_at: i % 4 ? ha((i % 20) / 1.5) : null })), contacts: lista(40, (i) => ({ ...contato(i, o), created_at: ha((i * i * 0.37) % 27) })),
        companies: lista(6, (i) => empresa(i, o)), stages: lista(ETAPAS.length, (i) => etapa(i, o)), pipelines: [{ id: id("funil", 0), name: "Vendas" }], members: lista(PESSOAS, pessoa),
      };
    case "relatorios-salvos": return [{ id: id("relatorio", 0), name: "Base por responsável", dados: "contacts", campos: ["name", "email", "owner"] }];
    case "marketing": {
      const n = new Date().getDate();
      return {
        campanhas: lista(5, (i): Linha => ({ id: id("campanha", i), nome: da(TITULOS, i), plataforma: "meta", canal: null, situacao: "ativa", investido: 3083 - i * 400, impressoes: 52_050 - i * 9000, cliques: 968 - i * 120, leads: 48 - i * 6, receita: 0 })), temGoogle: false,
        eixo: { rotulos: lista(n, (i) => `${i + 1} dez`), porMes: false }, investido: { meta: investido(n), google: lista(n, () => 0) }, leads: lista(n, (i) => i % 5), totalDeLeads: 17,
        origens: ["Site e formulários", "Indicação", "Importação", "WhatsApp"].map((nome, i) => ({ nome, valor: 9 - i * 2 })), funil: ["Visitantes do site", "Leads", "Qualificados", "Negócios", "Ganhos"].map((nome, i) => ({ nome, valor: 159 - i * 34 })),
      };
    }
    case "produtos":
      return que === "metricas" ? { receita_recorrente: 5400, ticket_medio: 87_400, mais_vendido: { produto_id: id("produto", 0), nome: "Plano da equipe", clientes: 7, vendas_mes: 4 }, por_produto: lista(5, (i) => ({ produto_id: id("produto", i), clientes: 7 - i, vendas_mes: 4 })) } : lista(8, (i) => produto(i, o));
    case "orcamentos":
      if (que === "eventos" || chave[1] === "eventos") return [];
      if (que === "inicio") return lista(4, (i) => ({ ...orcamento(i, o), status: "enviado", motivo: "visto" }));
      return lista(chave[1] === "negocio" ? 1 : daTela(), (i) => orcamento(i, o));
    case "orcamento-modelos": return [{ id: id("modelo", 0), org_id: o, nome: "Proposta padrão", titulo: "Proposta padrão", itens: [item(0)], validade_dias: 15, desconto: 0, condicoes: null, observacoes: null, mensagem: null, pedir_assinatura: false, pagamento: { pix: false, entrada: null, link: null }, created_at: ha(30), updated_at: ha(3) }];
    case "agente":
      if (chave[1] === "quem-altera") return "todos";
      if (chave[1] === "conversas") return lista(4, (i) => ({ id: id("conversa", i), titulo: "Quem precisa de resposta hoje", atualizada_em: ha(i) }));
      return lista(4, (i): Linha => ({ id: id("fala", i), quem: i % 2 ? "agente" : "pessoa", texto: i % 2 ? "Há três conversas esperando resposta. A mais antiga é de ontem, e as outras chegaram hoje cedo." : "Quem precisa de resposta hoje?", acao: null, acao_estado: null, created_at: ha(0, 4 - i) }));
    case "emails": return lista(daTela(), (i) => email(i, chave));
    case "email-connections": return que !== "minha" ? [caixaDeEmail(chave, fora.eu)] : fora.jaVista(chave) ? caixaDeEmail(chave, fora.eu) : null;
    case "emails-corpos": return {};
    case "emails-no-texto": return [];
    case "assinatura-da-empresa": return { config: {} };
    case "minha-assinatura": return {};
    case "auditoria": return lista(daTela(), (i): Linha => ({ id: id("registro", i), created_at: ha(i / 4), action: da(["update", "create", "delete"], i), entity_type: da(["contact", "deal", "company"], i), entity_id: null, user_id: id("pessoa", i % PESSOAS), ip_address: "10.0.0.1" }));
    case "equipe":
      return {
        pessoas: lista(PESSOAS, (i) => ({ id: id("pessoa", i), nome: pessoa(i).name, email: "pessoa@empresa.com", cargo: "Consultor", papel: i ? "member" : "owner", recebeLeads: true })), convites: [],
        equipes: [{ id: id("equipe", 0), org_id: o, name: "Comercial", description: "Time de vendas", created_at: ha(60) }], vinculos: lista(PESSOAS, (i) => ({ team_id: id("equipe", 0), user_id: id("pessoa", i), joined_at: ha(50) })),
      };
    case "automacoes-prontas": case "api-keys": case "webhooks": case "ligacoes": case "gmail-pastas": return [];
    case "integracoes":
      // Já vista, vem a conta ligada, e `naQuantidade` apaga o que esta empresa não tem.
      if (que === "whatsapp") return fora.jaVista(chave)
        ? { conta: { provider: "evolution" }, numero: { display_phone_number: "+5511930000000" }, pessoais: [], antiga: { display_phone_number: "+5511930000000" } }
        : { conta: null, numero: null, pessoais: [], antiga: null };
      if (que === "instagram") return fora.jaVista(chave) ? { username: "empresa", venceEm: ha(-40) } : null;
      if (que === "instagram-app") return { configurado: false, origem: "nenhum" };
      if (que === "google") return { client_id: "", client_secret_configured: false, origem: "nenhum" };
      return [];
    case "sessoes": return [{ atual: true, criada_em: ha(3), email: "pessoa@empresa.com", expira_em: ha(-9), ip: "10.0.0.1", papel: "owner", pessoa: String(pessoa(0).name), session_id: id("sessao", 0), ultima_atividade: ha(0), user_agent: "Mozilla/5.0 (Macintosh) Safari/605.1.15", user_id: id("pessoa", 0) }];
  }
}
