/**
 * O orçamento visto e respondido pelo CLIENTE, sem login.
 *
 * O cliente não tem sessão: `auth.uid()` é nulo e toda política de RLS recusa. Por isso o acesso
 * não passa por RLS, passa por aqui, com `service_role`, devolvendo campo escolhido a dedo.
 *
 * O QUE NUNCA SAI: a nota interna, `owner_id`, `org_id`, o id do negócio, contato de terceiros, e
 * qualquer outro orçamento. A consulta é sempre por `token`, nunca por id: não há como pedir "o próximo".
 */
import { marcaDeSettings } from "../marca.ts";
import { aplicarEscolha, totaisDoOrcamento, totalDoItem, venceu } from "./conta.ts";
import { documentoOculto, documentoValido, formatarDocumento, pixCopiaECola, recebimentoDeSettings } from "./pix.ts";
import { empresaDaPessoa, travaDaEmpresa } from "../acesso.ts";

// deno-lint-ignore no-explicit-any
type Admin = any;
export type Resposta = { status: number; corpo: Record<string, unknown> };
/** Avisa outros sistemas (webhooks). Falhar aqui nunca desfaz a resposta do cliente. */
type Avisar = (orgId: string, evento: string, dados: Record<string, unknown>) => Promise<void>;

/** 64 hex, como a tabela guarda. Recusar antes de consultar evita virar um oráculo de "existe ou não". */
const TOKEN_VALIDO = /^[0-9a-f]{64}$/;
/** Traços "M12 30L14 33": é o único formato de desenho que entra, porque vai para um <path>. */
const TRACOS = /^(?:M\d{1,3} \d{1,3}(?:L\d{1,3} \d{1,3})*)+$/;
/** Quem não consegue desenhar assina com o nome digitado. */
const COM_O_NOME = "nome";
const LIMITE_DE_MENSAGENS = 20;

const erro = (status: number, error: string, mais: Record<string, unknown> = {}): Resposta => ({ status, corpo: { error, ...mais } });
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "");
const dinheiro = (v: number, moeda: string) => v.toLocaleString("pt-BR", { style: "currency", currency: moeda });

type Orc = {
  id: string; org_id: string; owner_id: string | null; created_at: string; numero: number; titulo: string | null; status: string;
  valido_ate: string | null; desconto: number; moeda: string; contact_id: string | null; deal_id: string | null; visto_em: string | null;
  decidido_em: string | null; decidido_por: string | null; motivo_recusa: string | null; condicoes: string | null; mensagem: string | null;
  revisao: number; pedir_assinatura: boolean; pagamento: Record<string, unknown> | null; resposta: Comprovante | null; pergunta_em: string | null;
};
type Item = {
  id: string; produto_id: string | null; nome: string; descricao: string | null; unidade: string; preco_unit: number; quantidade: number;
  desconto: number; ordem: number; tipo: string; escolhido: boolean;
};
type Comprovante = {
  nome: string; documento: string | null; assinatura: string | null; em: string; ip: string | null; navegador: string | null;
  revisao: number; subtotal: number; desconto: number; total: number; itens: Record<string, unknown>[]; codigo: string;
};

export async function atenderOrcamento(req: Request, admin: Admin, avisar?: Avisar): Promise<Resposta> {
  const url = new URL(req.url);
  const token = (url.searchParams.get("token") ?? "").trim();
  if (!TOKEN_VALIDO.test(token)) return erro(400, "Link inválido.");

  const { data: orc, error } = await admin.from("orcamentos")
    .select("id, org_id, owner_id, created_at, numero, titulo, status, valido_ate, desconto, moeda, contact_id, deal_id, visto_em, decidido_em, decidido_por, motivo_recusa, condicoes, mensagem, revisao, pedir_assinatura, pagamento, resposta, pergunta_em")
    .eq("token", token).maybeSingle() as { data: Orc | null; error: unknown };
  if (error) throw error;
  // A mesma resposta do token malformado: diferenciar deixaria descobrir quais existem.
  if (!orc) return erro(404, "Link inválido.");
  if (await travaDaEmpresa(admin, orc.org_id, "orcamento")) return erro(403, "Este orçamento está fora do ar. Fale com quem enviou.");

  // O cartão do WhatsApp: só o que já aparece no título da página, sem contar visita.
  if (req.method === "GET" && url.searchParams.get("so") === "cartao") {
    const { data: org } = await admin.from("organizations").select("name, settings").eq("id", orc.org_id).maybeSingle();
    return { status: 200, corpo: { empresa: org?.name ?? null, titulo: orc.titulo, numero: orc.numero, logo: marcaDeSettings(org?.settings).logo } };
  }
  const equipe = await ehDaEquipe(req, admin, orc);
  if (req.method === "GET") {
    // A página relê a conversa de tempos em tempos: isso não é uma nova visita.
    if (url.searchParams.get("so") === "conversa") {
      return { status: 200, corpo: { conversa: await conversaDe(admin, orc), status: orc.status, revisao: orc.revisao } };
    }
    if (!equipe) await registrarVisita(admin, orc);
    return { status: 200, corpo: { ...(await publicoDe(admin, orc)), equipe } };
  }
  if (req.method !== "POST") return erro(405, "Método não suportado.");
  if (equipe) return erro(403, "Só o cliente responde por aqui. Para registrar a resposta dele, use o CRM.");

  const corpo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // Sem `acao` é a página antiga, ainda aberta no navegador de alguém.
  switch (corpo.acao ?? "decidir") {
    case "decidir": return decidir(req, admin, orc, corpo, avisar);
    case "perguntar": case "renovar": return perguntar(admin, orc, corpo);
    case "pagou": return avisarPagamento(admin, orc, avisar);
    default: return erro(400, "Pedido inválido.");
  }
}

/** Quem abre logado na MESMA empresa está conferindo: não conta como visita nem responde pelo cliente. */
async function ehDaEquipe(req: Request, admin: Admin, orc: Orc): Promise<boolean> {
  const sessao = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!sessao) return false;
  const { data } = await admin.auth.getUser(sessao);
  if (!data?.user) return false;
  const { data: perfil } = await empresaDaPessoa(admin, data.user.id);
  return perfil?.org_id === orc.org_id;
}

// ── Ver ──

async function itensDe(admin: Admin, orc: Orc): Promise<Item[]> {
  const { data, error } = await admin.from("orcamento_itens")
    .select("id, produto_id, nome, descricao, unidade, preco_unit, quantidade, desconto, ordem, tipo, escolhido")
    .eq("orcamento_id", orc.id).order("ordem");
  if (error) throw error;
  return (data ?? []) as Item[];
}

async function conversaDe(admin: Admin, orc: Orc) {
  const { data } = await admin.from("orcamento_eventos").select("id, tipo, autor, nome, texto, user_id, created_at")
    .eq("orcamento_id", orc.id).in("tipo", ["mensagem", "renovar"]).order("created_at").limit(200);
  const linhas = (data ?? []) as { id: string; autor: string; nome: string | null; texto: string | null; user_id: string | null; created_at: string }[];
  const quem = [...new Set(linhas.map((l) => l.user_id).filter(Boolean))];
  const { data: pessoas } = quem.length ? await admin.from("profiles").select("id, name").eq("org_id", orc.org_id).in("id", quem) : { data: [] };
  const nomes = new Map(((pessoas ?? []) as { id: string; name: string | null }[]).map((p) => [p.id, p.name]));
  return linhas.map((l) => ({ id: l.id, autor: l.autor, nome: l.autor === "equipe" ? nomes.get(l.user_id ?? "") ?? null : l.nome, texto: l.texto, em: l.created_at }));
}

async function publicoDe(admin: Admin, orc: Orc): Promise<Record<string, unknown>> {
  const [itens, conversa, { data: org }, { data: dono }, { data: pessoa }] = await Promise.all([
    itensDe(admin, orc), conversaDe(admin, orc),
    admin.from("organizations").select("name, settings").eq("id", orc.org_id).maybeSingle(),
    orc.owner_id ? admin.from("profiles").select("name").eq("id", orc.owner_id).maybeSingle() : { data: null },
    orc.contact_id ? admin.from("contacts").select("first_name, last_name, title, company_id").eq("id", orc.contact_id).maybeSingle() : { data: null },
  ]);
  const { data: empresaDoCliente } = pessoa?.company_id
    ? await admin.from("companies").select("name").eq("id", pessoa.company_id).maybeSingle() : { data: null };
  const idsDosProdutos = [...new Set(itens.map((i) => i.produto_id).filter(Boolean))];
  const { data: produtos } = idsDosProdutos.length
    ? await admin.from("produtos").select("id, foto_url").eq("org_id", orc.org_id).in("id", idsDosProdutos) : { data: [] };
  const fotos = new Map(((produtos ?? []) as { id: string; foto_url: string | null }[]).map((p) => [p.id, p.foto_url]));
  const { data: avisos } = orc.status === "aprovado"
    ? await admin.from("orcamento_eventos").select("created_at").eq("orcamento_id", orc.id).eq("tipo", "pagamento").order("created_at").limit(1) : { data: [] };

  // Campo a campo e só texto: `settings` guarda também configuração interna.
  const bruta = (org?.settings as Record<string, unknown> | null)?.empresa as Record<string, unknown> | undefined;
  const emitente: Record<string, string> = {};
  for (const k of ["razao_social", "cnpj", "endereco", "telefone", "email", "site"]) {
    const v = bruta?.[k];
    if (typeof v === "string" && v.trim()) emitente[k] = v.trim();
  }
  const { logo, cor, larga, clara } = marcaDeSettings(org?.settings);

  const tratamento = /^(dra?|sra?|prof\.?)\.?$/i.test((pessoa?.title ?? "").trim()) ? `${String(pessoa.title).trim().replace(/\.?$/, ".")} ` : "";
  const nomeDaPessoa = pessoa ? `${tratamento}${[pessoa.first_name, pessoa.last_name].filter(Boolean).join(" ")}`.trim() : "";
  const { subtotal, desconto, total } = totaisDoOrcamento(itens, Number(orc.desconto));
  const r = orc.resposta;

  return {
    numero: orc.numero, titulo: orc.titulo, empresa: org?.name ?? null, emitente, marca: { logo, cor, larga, clara },
    // Sem e-mail e telefone: o link pode ser encaminhado, e contato de terceiros não vai junto.
    para: [empresaDoCliente?.name, nomeDaPessoa].filter(Boolean).join(", ") || null,
    cliente: empresaDoCliente?.name ?? (nomeDaPessoa || null),
    contato: empresaDoCliente?.name ? (nomeDaPessoa || null) : null,
    primeiro_nome: pessoa?.first_name?.trim().split(/\s+/)[0] || null,
    responsavel: dono?.name ?? null,
    emitido_em: orc.created_at, mensagem: orc.mensagem, condicoes: orc.condicoes,
    status: orc.status, valido_ate: orc.valido_ate, expirado: !orc.decidido_em && venceu(orc.valido_ate),
    moeda: orc.moeda, revisao: orc.revisao, pedir_assinatura: orc.pedir_assinatura,
    itens: itens.map((i) => ({
      id: i.id, nome: i.nome, descricao: i.descricao, unidade: i.unidade, preco_unit: Number(i.preco_unit), quantidade: Number(i.quantidade),
      desconto: Number(i.desconto), total: totalDoItem(i), tipo: i.tipo, escolhido: i.escolhido, foto: enderecoSeguro(fotos.get(i.produto_id ?? "")),
    })),
    // O geral como foi digitado: a página refaz a soma quando o cliente marca um opcional.
    desconto_geral: Number(orc.desconto) || 0, subtotal, desconto, total,
    decidido_em: orc.decidido_em, decidido_por: orc.decidido_por, motivo_recusa: orc.motivo_recusa,
    comprovante: r && orc.status === "aprovado"
      ? { codigo: r.codigo, nome: r.nome, documento: r.documento ? documentoOculto(r.documento) : null, assinatura: r.assinatura, em: r.em, total: r.total }
      : null,
    pagamento: pagamentoDe(orc, org?.settings, total, !!avisos?.length),
    conversa,
  };
}

const enderecoSeguro = (v: unknown): string | null => (typeof v === "string" && /^https:\/\/[^\s"'<>]+$/.test(v) ? v : null);

/** Antes de aprovar, só COMO se paga. O código e o link aparecem depois, com o valor do que foi escolhido. */
function pagamentoDe(orc: Orc, settings: unknown, total: number, avisado: boolean) {
  const p = orc.pagamento ?? {};
  const quem = p.pix === true && orc.moeda === "BRL" ? recebimentoDeSettings(settings) : null;
  const link = enderecoSeguro(p.link);
  if (!quem && !link) return null;
  const entrada = Number(p.entrada) > 0 && Number(p.entrada) < 100 ? Number(p.entrada) : null;
  const base = { entrada, pix: !!quem, link: !!link };
  if (orc.status !== "aprovado") return base;
  const valor = Math.round(total * (entrada ?? 100)) / 100;
  if (valor <= 0) return null;
  return {
    ...base, valor, avisado, endereco: link,
    copia_e_cola: quem ? pixCopiaECola({ chave: quem.chave, nome: quem.nome, valor, identificador: `ORC${orc.numero}` }) : null,
    recebedor: quem?.nome ?? null,
  };
}

async function registrarVisita(admin: Admin, orc: Orc) {
  // Soma atômica: duas abas ao mesmo tempo não perdem contagem. Medir nunca impede o cliente de ver.
  const { error } = await admin.rpc("registrar_visualizacao_orcamento", { _id: orc.id });
  if (error) console.error("registrar_visualizacao_orcamento", error);
  // Se o cliente abriu, alguém mandou: o rascunho vira enviado sem depender de ninguém marcar.
  if (orc.status === "rascunho") await admin.from("orcamentos").update({ status: "enviado", enviado_em: new Date().toISOString() }).eq("id", orc.id).eq("status", "rascunho");
  if (orc.visto_em || error) return;
  await registrarEvento(admin, orc, { tipo: "visto" });
  await registrarAtividade(admin, orc, `Orçamento #${orc.numero} visualizado pelo cliente`, "O cliente abriu o link do orçamento.");
}

// ── O que fica registrado ──

async function registrarEvento(admin: Admin, orc: Orc, e: { tipo: string; nome?: string | null; texto?: string | null }) {
  const { error } = await admin.from("orcamento_eventos").insert({ org_id: orc.org_id, orcamento_id: orc.id, autor: "cliente", ...e });
  if (error) console.error("orcamento: evento não gravado", error);
  return !error;
}

/**
 * A linha no histórico do contato ou do negócio. `completed_at` preenchido porque o evento JÁ
 * aconteceu. Sem contato e sem negócio não grava: seria uma atividade que não é de ninguém.
 * Falhar aqui NÃO derruba a resposta do cliente, que já clicou.
 */
async function registrarAtividade(admin: Admin, orc: Orc, titulo: string, corpo: string | null) {
  if (!orc.contact_id && !orc.deal_id) return;
  const { error } = await admin.from("activities").insert({
    org_id: orc.org_id, contact_id: orc.contact_id, deal_id: orc.deal_id, type: "orcamento",
    title: titulo, body: corpo, completed_at: new Date().toISOString(),
  });
  if (error) console.error("orcamento: atividade não gravada", error);
}

const relido = async (admin: Admin, id: string): Promise<Orc> =>
  (await admin.from("orcamentos")
    .select("id, org_id, owner_id, created_at, numero, titulo, status, valido_ate, desconto, moeda, contact_id, deal_id, visto_em, decidido_em, decidido_por, motivo_recusa, condicoes, mensagem, revisao, pedir_assinatura, pagamento, resposta, pergunta_em")
    .eq("id", id).single()).data;

// ── Responder ──

async function decidir(req: Request, admin: Admin, orc: Orc, c: Record<string, unknown>, avisar?: Avisar): Promise<Resposta> {
  const decisao = c.decisao;
  if (decisao !== "aprovado" && decisao !== "recusado") return erro(400, "Decisão inválida.");
  if (orc.decidido_em) return erro(409, "Este orçamento já foi respondido.", await publicoDe(admin, orc));
  if (venceu(orc.valido_ate)) return erro(410, "Este orçamento venceu. Peça um novo.", await publicoDe(admin, orc));

  const nome = texto(c.nome, 120);
  if (!nome) return erro(400, "Escreva seu nome para confirmar.");
  const revisao = c.revisao === undefined ? orc.revisao : Number(c.revisao);
  const motivo = decisao === "recusado" ? texto(c.motivo, 500) || null : null;

  const itens = await itensDe(admin, orc);
  const ids = Array.isArray(c.escolhidos) ? c.escolhidos.filter((x): x is string => typeof x === "string") : null;
  const escolhidos = decisao === "aprovado" ? aplicarEscolha(itens, ids) : aplicarEscolha(itens, null) ?? itens;
  if (!escolhidos) return erro(400, "Escolha uma das opções para continuar.");

  let documento: string | null = null, assinatura: string | null = null;
  if (decisao === "aprovado" && orc.pedir_assinatura) {
    if (!documentoValido(texto(c.documento, 30))) return erro(400, "Confira o CPF ou CNPJ.");
    documento = formatarDocumento(texto(c.documento, 30));
    assinatura = texto(c.assinatura, 20_000);
    if (assinatura !== COM_O_NOME && !TRACOS.test(assinatura)) return erro(400, "Assine para confirmar.");
  }

  const { subtotal, desconto, total } = totaisDoOrcamento(escolhidos, Number(orc.desconto));
  const em = new Date().toISOString();
  // O comprovante guarda uma CÓPIA do que foi aprovado: vale por si, mesmo que o resto mude.
  const conteudo = {
    nome, documento, em, revisao, subtotal, desconto, total,
    itens: escolhidos.filter((i) => i.escolhido).map((i) => ({
      nome: i.nome, unidade: i.unidade, quantidade: Number(i.quantidade), preco_unit: Number(i.preco_unit), desconto: Number(i.desconto), total: totalDoItem(i),
    })),
  };
  const resposta: Comprovante = {
    ...conteudo, assinatura,
    ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 60) || null,
    navegador: texto(req.headers.get("user-agent"), 300) || null,
    codigo: await codigoDe(`${orc.id}|${JSON.stringify(conteudo)}|${assinatura ?? ""}`),
  };

  // Trava, confere e grava numa transação só: dois cliques ao mesmo tempo não gravam duas respostas.
  const { data: resultado, error } = await admin.rpc("responder_orcamento", {
    _id: orc.id, _revisao: revisao, _decisao: decisao, _nome: nome, _motivo: motivo,
    _escolhidos: escolhidos.filter((i) => i.escolhido).map((i) => i.id), _resposta: resposta,
  });
  if (error) throw error;
  const agora = await relido(admin, orc.id);
  if (resultado === "mudou") return erro(409, "Este orçamento foi atualizado agora. Confira os valores e responda de novo.", { mudou: true, ...(await publicoDe(admin, agora)) });
  if (resultado !== "ok") return erro(409, "Este orçamento já foi respondido.", await publicoDe(admin, agora));

  const extras = escolhidos.filter((i) => i.tipo !== "incluido" && i.escolhido).map((i) => i.nome);
  await registrarAtividade(admin, orc, `Orçamento #${orc.numero} ${decisao} por ${nome}`,
    decisao === "aprovado" ? [`Total: ${dinheiro(total, orc.moeda)}`, extras.length ? `Escolheu: ${extras.join(", ")}` : ""].filter(Boolean).join("\n") : motivo ? `Motivo: ${motivo}` : null);
  await avisar?.(orc.org_id, decisao === "aprovado" ? "quote.approved" : "quote.rejected", {
    id: orc.id, number: orc.numero, title: orc.titulo, contact_id: orc.contact_id, deal_id: orc.deal_id, total, currency: orc.moeda, answered_by: nome, reason: motivo,
  }).catch((e) => console.error("orcamento: aviso não enviado", e));
  return { status: 200, corpo: await publicoDe(admin, agora) };
}

async function codigoDe(conteudo: string): Promise<string> {
  const resumo = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(conteudo)));
  return Array.from(resumo.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
}

async function perguntar(admin: Admin, orc: Orc, c: Record<string, unknown>): Promise<Resposta> {
  const renovar = c.acao === "renovar";
  const nome = texto(c.nome, 120), mensagem = texto(c.texto, 2000) || (renovar ? "Quero um orçamento atualizado." : "");
  if (!mensagem) return erro(400, "Escreva a sua dúvida.");
  if (!nome) return erro(400, "Escreva seu nome para a equipe saber quem perguntou.");

  const { count } = await admin.from("orcamento_eventos").select("id", { count: "exact", head: true })
    .eq("orcamento_id", orc.id).eq("autor", "cliente").gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) >= LIMITE_DE_MENSAGENS) return erro(429, "Você já mandou várias mensagens hoje. Aguarde a resposta da equipe.");
  if (!(await registrarEvento(admin, orc, { tipo: renovar ? "renovar" : "mensagem", nome, texto: mensagem }))) throw new Error("mensagem não gravada");
  // Uma linha por assunto no histórico, e não uma por mensagem.
  if (!orc.pergunta_em) await registrarAtividade(admin, orc, `${nome} ${renovar ? "pediu um orçamento novo" : "perguntou"} no orçamento #${orc.numero}`, mensagem);
  return { status: 200, corpo: { conversa: await conversaDe(admin, orc), status: orc.status, revisao: orc.revisao } };
}

/** O cliente DIZ que pagou. Ninguém conferiu nada: quem confirma é a equipe, no banco dela. */
async function avisarPagamento(admin: Admin, orc: Orc, avisar?: Avisar): Promise<Resposta> {
  if (orc.status !== "aprovado") return erro(409, "O orçamento ainda não foi aprovado.");
  const { data: jaAvisou } = await admin.from("orcamento_eventos").select("id").eq("orcamento_id", orc.id).eq("tipo", "pagamento").limit(1);
  if (!jaAvisou?.length) {
    await registrarEvento(admin, orc, { tipo: "pagamento", nome: orc.decidido_por });
    await registrarAtividade(admin, orc, `Cliente avisou que pagou o orçamento #${orc.numero}`, "Confira no banco antes de dar como recebido.");
    await avisar?.(orc.org_id, "quote.payment_reported", { id: orc.id, number: orc.numero, deal_id: orc.deal_id }).catch((e) => console.error("orcamento: aviso não enviado", e));
  }
  return { status: 200, corpo: await publicoDe(admin, orc) };
}
