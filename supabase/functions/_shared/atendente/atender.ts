/**
 * Responde a uma mensagem que chegou pelo WhatsApp. O que vale também para o Instagram está em
 * `responder`; o que muda de um canal para o outro, em `Meio`.
 *
 * A regra de ouro: na dúvida, calar e deixar para a equipe. Falha aqui nunca pode derrubar o
 * recebimento da mensagem, e uma pessoa que entrou na conversa sempre vence o atendente.
 */
import { carregarCredencial, conexaoParaEnviar, LIMITE_ATINGIDO, origemDa, reservarEnvio, resolverProvedor } from "../whatsapp/index.ts";
import { conversarComIa, escolherCaminho, motivoDaIa, type FalaDaConversa } from "./ia.ts";
import { objeto, primeiroNome } from "./base.ts";
import { andar, type Entrada, type Estado, type Ia, type Passo } from "./fluxo.ts";
import { estaComEquipe, lerConfig, type Config } from "./regras.ts";
import { travaDaEmpresa } from "../acesso.ts";

// deno-lint-ignore no-explicit-any
export type Banco = any;
export type Mensagem = { id: string; direction: string; body: string | null; status: string; created_at: string; automatica: string | null; message_type?: string };
type Conversa = { orgId: string; telefone: string; contactId: string | null };
export type Linha = { telefone: string; pausado_ate: string | null; liberado_em: string | null; bloco: string | null; erros: number; dados: unknown; terminou_em: string | null; fluxo_id?: string | null };

/** O que muda de um canal para o outro. */
export type Meio = {
  /** As últimas mensagens da conversa, da mais antiga para a mais nova. */
  ler: () => Promise<Mensagem[]>;
  enviar: (passo: Passo, automatica: string) => Promise<void>;
  anotarErro: (erro: string) => Promise<void>;
  /** O que o canal deixa sair agora. */
  ajustar?: (passos: Passo[], mensagens: Mensagem[]) => Passo[];
  segue?: () => Promise<boolean | null>;
};
/** Qual fluxo responde. `novo`: começa do início, mesmo com a conversa parada em outro. */
export type Plano = { config: Config; fluxoId?: string; novo?: boolean; texto?: string; aoResponder?: () => Promise<void> };

/** Quem escreve "oi", "tudo bem?" e "queria saber o preço" em três mensagens recebe UMA resposta. */
export const ESPERA = 6_000;
const PAUSAS = 30_000;
const HORA = 3_600_000;

export async function atender(db: Banco, p: Conversa & { mensagemId: string }): Promise<void> {
  const { data: atendente } = await db.from("atendentes").select("ligado, config").eq("org_id", p.orgId).maybeSingle();
  if (!atendente?.ligado || await travaDaEmpresa(db, p.orgId, "whatsapp")) return;
  await new Promise((r) => setTimeout(r, ESPERA));
  const meio = noWhatsapp(db, p);
  await comRegistro(meio, () => responder(db, p, meio, () => ({ config: lerConfig(atendente.config) }), p.mensagemId));
}

/** O prazo de "Não respondeu" venceu. Quem chama já reservou a conversa (`vencidas_do_atendente`). */
export async function cobrar(db: Banco, p: Conversa): Promise<void> {
  const { data: atendente } = await db.from("atendentes").select("ligado, config").eq("org_id", p.orgId).maybeSingle();
  if (!atendente?.ligado || await travaDaEmpresa(db, p.orgId, "whatsapp")) return;
  const meio = noWhatsapp(db, p);
  await comRegistro(meio, () => responder(db, p, meio, () => ({ config: lerConfig(atendente.config) }), null));
}

export async function comRegistro<T>(meio: Pick<Meio, "anotarErro">, fazer: () => Promise<T>): Promise<T | null> {
  try { return await fazer(); } catch (e) {
    console.error("atendente", e instanceof Error ? e.message : e);
    await meio.anotarErro(motivoDaIa(e));
    return null;
  }
}

const noWhatsapp = (db: Banco, p: Conversa): Meio => ({
  ler: async () => {
    const base = db.from("whatsapp_messages").select("id, direction, body, status, created_at, automatica").eq("org_id", p.orgId);
    const { data, error } = await (p.contactId ? base.eq("contact_id", p.contactId) : base.or(`from_number.eq.${p.telefone},to_number.eq.${p.telefone}`))
      .order("created_at", { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Mensagem[]).reverse();
  },
  enviar: (passo, automatica) => enviar(db, p, passo, automatica),
  anotarErro: async (erro) => { await db.rpc("anotar_atendente", { _org: p.orgId, _erro: erro }); },
});

/**
 * Lê a conversa, reserva a resposta, anda pelo fluxo e manda o que ele disser. `mensagemId` nulo:
 * ninguém escreveu, foi o prazo que venceu. `avulsa`: não espera ser a última da conversa (cada
 * comentário pede a sua resposta). Devolve se respondeu.
 */
export async function responder(db: Banco, p: Conversa, meio: Meio, planejar: (estado: Linha, novas: Mensagem[], mensagens: Mensagem[]) => Plano | null, mensagemId: string | null, avulsa = false): Promise<boolean> {
  const mensagens = await meio.ler();
  const ultima = ultimaDe(mensagens);
  let estado: Linha | undefined;
  if (mensagemId) {
    // Chegou outra depois desta, ou alguém já respondeu: quem veio por último cuida.
    if (!avulsa && ultima?.id !== mensagemId) return false;
    const { data, error } = await db.rpc("reservar_atendimento", { _org: p.orgId, _telefone: p.telefone, _mensagem: mensagemId });
    if (error) throw new Error(error.message);
    estado = data?.[0];
  } else {
    // A pessoa respondeu no instante em que o prazo venceu: a resposta dela já está sendo tratada.
    if (ultima?.direction !== "outbound") return false;
    const { data, error } = await db.rpc("conversa_do_atendente", { _org: p.orgId, _telefone: p.telefone });
    if (error) throw new Error(error.message);
    estado = data?.[0];
  }
  if (!estado) return false;

  const agora = new Date();
  const ha = (m: Mensagem) => agora.getTime() - Date.parse(m.created_at);
  let ultimaSaida = mensagens.length - 1;
  while (ultimaSaida >= 0 && mensagens[ultimaSaida].direction !== "outbound") ultimaSaida--;
  const novas = mensagens.slice(ultimaSaida + 1).filter((m) => ha(m) < HORA);
  const plano = planejar(estado, novas, mensagens);
  if (!plano) return false;
  const { config } = plano;
  const daEquipe = [...mensagens].reverse().find((m) => m.direction === "outbound" && !m.automatica && m.status !== "failed");
  const hoje = mensagens.filter((m) => m.direction === "outbound" && m.automatica && m.automatica !== "sequencia" && ha(m) < 24 * HORA);

  const [{ data: contato }, { data: empresa }, { data: propria }, { data: telefonia }, semIa] = await Promise.all([
    p.contactId ? db.from("contacts").select("first_name, lifecycle_stage").eq("id", p.contactId).eq("org_id", p.orgId).maybeSingle() : { data: null },
    db.from("organizations").select("name").eq("id", p.orgId).maybeSingle(),
    db.from("atendente_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
    db.from("telefonia_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
    travaDaEmpresa(db, p.orgId, "ia"),
  ]);
  const chave = (semIa ? null : propria?.anthropic_key ?? telefonia?.anthropic_key ?? null) as string | null;
  const nome = primeiroNome(contato?.first_name), daEmpresa = (empresa?.name ?? "") as string;
  const conversa = mensagens.slice(-30).filter((m) => m.body && m.status !== "failed").map((m): FalaDaConversa => ({
    quem: m.direction === "inbound" ? "cliente" : m.automatica && m.automatica !== "sequencia" ? "atendente" : "equipe", texto: m.body!,
  }));
  const ia: Ia | null = chave ? {
    escolher: (x) => escolherCaminho(chave, { config, ...x }),
    conversar: (x) => conversarComIa(chave, { config, empresa: daEmpresa, nome, conversa, agora, ...x }),
  } : null;

  const antes: Estado = {
    bloco: plano.novo ? null : estado.bloco, erros: plano.novo ? 0 : estado.erros, terminouEm: estado.terminou_em ? new Date(estado.terminou_em) : null,
    dados: Object.fromEntries(Object.entries(objeto(estado.dados)).filter((x): x is [string, string] => typeof x[1] === "string")),
  };
  const entrada: Entrada = mensagemId ? { tipo: "mensagem", texto: plano.texto ?? textoDe(novas) } : { tipo: "prazo" };
  const perguntaSeSegue = !!meio.segue && config.fluxo.blocos.some((b) => b.tipo === "condicao" && b.condicao === "segue");
  const r = await andar(config, {
    agora, nome, empresa: daEmpresa, primeira: mensagens.length === novas.length,
    comEquipe: estaComEquipe({ pausadoAte: estado.pausado_ate, liberadoEm: estado.liberado_em, ultimaDaEquipe: daEquipe?.created_at ?? null, pausaHoras: config.equipe.pausa_horas, agora: agora.getTime() }),
    lead: !contato || contato.lifecycle_stage === "lead" || contato.lifecycle_stage === "contacted",
    automaticasHoje: hoje.length, respostasDaIaHoje: hoje.filter((m) => m.automatica === "ia").length,
    ...(perguntaSeSegue ? { segue: await meio.segue!() } : {}),
  }, antes, entrada, ia);
  if (r.calado) return false;
  if (r.erroDaIa) await meio.anotarErro(motivoDaIa(r.erroDaIa));
  // A IA leva alguns segundos. Se nesse meio tempo alguém escreveu, a resposta já nasceu velha.
  if (ia && !avulsa && ultimaDe(await meio.ler())?.id !== ultima!.id) return false;
  await plano.aoResponder?.();
  const passos = meio.ajustar?.(r.passos, mensagens) ?? r.passos;
  const fala = (x: Passo) => x.tipo === "texto" || x.tipo === "arquivo";
  // O canal não deixou cobrar: a pessoa ainda está na pergunta que recebeu, e não na que não saiu.
  if (!mensagemId && r.passos.some(fala) && !passos.some(fala)) Object.assign(r, { esperaMin: 0, estado: { ...r.estado, bloco: antes.bloco } });

  // O estado vai ANTES das mensagens: se o envio falhar no meio, a conversa não recomeça do zero.
  await db.from("atendente_conversas").update({
    bloco: r.estado.bloco, erros: r.estado.erros, dados: r.estado.dados, terminou_em: r.estado.terminouEm?.toISOString() ?? null,
    prazo_em: r.esperaMin > 0 ? new Date(agora.getTime() + r.esperaMin * 60_000).toISOString() : null, numero: p.telefone, contact_id: p.contactId,
    ...(plano.fluxoId ? { fluxo_id: plano.fluxoId } : {}),
  }).eq("org_id", p.orgId).eq("telefone", estado.telefone).throwOnError();

  const tipoDo = new Map(config.fluxo.blocos.map((b) => [b.id, b.tipo]));
  const textos = passos.filter((x) => x.tipo === "texto");
  let pausas = 0;
  for (const passo of passos) {
    if (passo.tipo === "espera") {
      // A função tem hora para acabar: somadas, as pausas não passam disto.
      const ms = Math.min(Number(passo.valor) * 1000 || 0, PAUSAS - pausas);
      pausas += ms;
      if (ms > 0) await new Promise((ok) => setTimeout(ok, ms));
      continue;
    }
    if (passo.tipo !== "texto" && passo.tipo !== "arquivo" && passo.tipo !== "publico") {
      const { error } = await db.rpc("acao_do_atendente", { _org: p.orgId, _contato: p.contactId, _tipo: passo.tipo, _valor: passo.valor });
      if (error) throw new Error(error.message);
      continue;
    }
    const daPassagem = !!r.passar && passo === textos.at(-1);
    await meio.enviar(passo, daPassagem ? "equipe" : tipoDo.get(passo.bloco) ?? "mensagem");
  }
  if (r.passar) {
    const { error } = await db.rpc("passar_para_equipe", { _org: p.orgId, _telefone: p.telefone, _contato: p.contactId, _resumo: [r.passar, r.resumo].filter(Boolean).join("\n\n") });
    if (error) throw new Error(error.message);
  }
  return true;
}

/** O comentário não conta: cada um tem a própria resposta, e não pode calar a do direct. */
const ultimaDe = (mensagens: Mensagem[]) => mensagens.filter((m) => m.message_type !== "comment").at(-1);
export const textoDe = (mensagens: Mensagem[]) => mensagens.map((m) => m.body ?? "").filter(Boolean).join("\n");

/** Como o próprio WhatsApp nomeia cada tipo: é assim que o eco do envio volta. */
const NO_WHATSAPP = { imagem: "image", video: "video", audio: "audio", arquivo: "document" } as const;

/** O endereço vale uma hora, o bastante para o canal baixar. A pasta é a da empresa: caminho de outra não abre. */
export async function enderecoDoArquivo(db: Banco, orgId: string, caminho: string): Promise<string> {
  if (!caminho.startsWith(`${orgId}/`) || caminho.includes("..")) throw new Error("Um arquivo do fluxo não é desta empresa.");
  const { data, error } = await db.storage.from("fluxo").createSignedUrl(caminho, 3600);
  if (error || !data?.signedUrl) throw new Error("Um arquivo do fluxo não foi encontrado. Envie de novo.");
  return data.signedUrl;
}

async function enviar(db: Banco, p: Conversa, passo: Passo, automatica: string) {
  const { arquivo, botoes } = passo;
  const tipo = arquivo ? NO_WHATSAPP[arquivo.tipo] : "text";
  const texto = arquivo ? passo.valor || (arquivo.tipo === "arquivo" && arquivo.nome) || `[${tipo}]` : passo.valor;
  const conexao = await conexaoParaEnviar(db, { orgId: p.orgId, userId: null, contactId: p.contactId, para: p.telefone });
  const credencial = conexao ? await carregarCredencial(db, p.orgId) : null;
  if (!conexao || !credencial?.ok) throw new Error("O WhatsApp da empresa não está conectado.");
  const url = arquivo ? await enderecoDoArquivo(db, p.orgId, arquivo.caminho) : "";
  if (!(await reservarEnvio(db, conexao.id))) throw new Error(LIMITE_ATINGIDO);

  // Antes de enviar: é por isto que o banco reconhece o eco da própria mensagem.
  await db.rpc("anotar_envio_do_atendente", { _org: p.orgId, _telefone: p.telefone, _texto: texto, _modulo: automatica });
  const provedor = resolverProvedor(credencial.cred.provider), rota = { origem: origemDa(conexao), para: p.telefone };
  const r = arquivo ? await provedor.enviarArquivo(credencial.cred, rota, { tipo: arquivo.tipo, url, legenda: passo.valor, nome: arquivo.nome })
    : botoes ? await provedor.enviarOpcoes(credencial.cred, rota, { ...botoes, numerado: texto })
    : await provedor.enviarTexto(credencial.cred, rota, texto);
  const { error } = await db.from("whatsapp_messages").upsert({
    org_id: p.orgId, contact_id: p.contactId, connection_id: conexao.id, user_id: null, direction: "outbound",
    from_number: conexao.display_phone_number ?? "", to_number: p.telefone, body: texto, message_type: tipo, automatica,
    wa_message_id: r.idMensagem, status: r.ok ? "sent" : "failed", error_message: r.ok ? null : (r.erro ?? "").slice(0, 500), raw: r.bruto,
  }, { onConflict: "org_id,wa_message_id" });
  if (error) console.error("atendente: mensagem não gravada", error.message);
  if (!r.ok) throw new Error(r.erro ?? "O WhatsApp recusou a resposta.");
  await db.rpc("anotar_atendente", { _org: p.orgId });
}
