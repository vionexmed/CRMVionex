/**
 * Responde a uma mensagem que chegou pelo WhatsApp.
 *
 * A regra de ouro: na dúvida, calar e deixar para a equipe. Falha aqui nunca pode derrubar o
 * recebimento da mensagem, e uma pessoa que entrou na conversa sempre vence o atendente.
 */
import { carregarCredencial, conexaoParaEnviar, LIMITE_ATINGIDO, origemDa, reservarEnvio, resolverProvedor } from "../whatsapp/index.ts";
import { conversarComIa, escolherCaminho, motivoDaIa, type FalaDaConversa } from "./ia.ts";
import { objeto, primeiroNome } from "./base.ts";
import { andar, type Entrada, type Estado, type Ia, type Passo } from "./fluxo.ts";
import { estaComEquipe, lerConfig } from "./regras.ts";

// deno-lint-ignore no-explicit-any
type Banco = any;
type Mensagem = { id: string; direction: string; body: string | null; status: string; created_at: string; automatica: string | null };
type Conversa = { orgId: string; telefone: string; contactId: string | null };
type Linha = { telefone: string; pausado_ate: string | null; liberado_em: string | null; bloco: string | null; erros: number; dados: unknown; terminou_em: string | null };

/** Quem escreve "oi", "tudo bem?" e "queria saber o preço" em três mensagens recebe UMA resposta. */
const ESPERA = 6_000;
const PAUSAS = 30_000;
const HORA = 3_600_000;
const COLUNAS = "telefone, pausado_ate, liberado_em, bloco, erros, dados, terminou_em";

export async function atender(db: Banco, p: Conversa & { mensagemId: string }): Promise<void> {
  const { data: atendente } = await db.from("atendentes").select("ligado, config").eq("org_id", p.orgId).maybeSingle();
  if (!atendente?.ligado) return;
  await new Promise((r) => setTimeout(r, ESPERA));
  await comRegistro(db, p.orgId, () => responder(db, p, atendente.config, p.mensagemId));
}

/** O prazo de "Não respondeu" venceu. Quem chama já reservou a conversa (`vencidas_do_atendente`). */
export async function cobrar(db: Banco, p: Conversa): Promise<void> {
  const { data: atendente } = await db.from("atendentes").select("ligado, config").eq("org_id", p.orgId).maybeSingle();
  if (!atendente?.ligado) return;
  await comRegistro(db, p.orgId, () => responder(db, p, atendente.config, null));
}

async function comRegistro(db: Banco, orgId: string, fazer: () => Promise<void>) {
  try { await fazer(); } catch (e) {
    console.error("atendente", e instanceof Error ? e.message : e);
    await db.rpc("anotar_atendente", { _org: orgId, _erro: motivoDaIa(e) });
  }
}

/** `mensagemId` nulo: ninguém escreveu, foi o prazo que venceu. */
async function responder(db: Banco, p: Conversa, gravado: unknown, mensagemId: string | null) {
  const config = lerConfig(gravado);
  const ler = async (): Promise<Mensagem[]> => {
    const base = db.from("whatsapp_messages").select("id, direction, body, status, created_at, automatica").eq("org_id", p.orgId);
    const { data, error } = await (p.contactId ? base.eq("contact_id", p.contactId) : base.or(`from_number.eq.${p.telefone},to_number.eq.${p.telefone}`))
      .order("created_at", { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Mensagem[]).reverse();
  };

  const mensagens = await ler();
  const ultima = mensagens.at(-1);
  let estado: Linha | undefined;
  if (mensagemId) {
    // Chegou outra depois desta, ou alguém já respondeu: quem veio por último cuida.
    if (ultima?.id !== mensagemId) return;
    const { data, error } = await db.rpc("reservar_atendimento", { _org: p.orgId, _telefone: p.telefone, _mensagem: mensagemId });
    if (error) throw new Error(error.message);
    estado = data?.[0];
  } else {
    // A pessoa respondeu no instante em que o prazo venceu: a resposta dela já está sendo tratada.
    if (ultima?.direction !== "outbound") return;
    const { data, error } = await db.rpc("conversa_do_atendente", { _org: p.orgId, _telefone: p.telefone });
    if (error) throw new Error(error.message);
    estado = data?.[0];
  }
  if (!estado) return;

  const agora = new Date();
  const ha = (m: Mensagem) => agora.getTime() - Date.parse(m.created_at);
  let ultimaSaida = mensagens.length - 1;
  while (ultimaSaida >= 0 && mensagens[ultimaSaida].direction !== "outbound") ultimaSaida--;
  const novas = mensagens.slice(ultimaSaida + 1).filter((m) => ha(m) < HORA);
  const daEquipe = [...mensagens].reverse().find((m) => m.direction === "outbound" && !m.automatica && m.status !== "failed");
  const hoje = mensagens.filter((m) => m.direction === "outbound" && m.automatica && m.automatica !== "sequencia" && ha(m) < 24 * HORA);

  const [{ data: contato }, { data: empresa }, { data: propria }, { data: telefonia }] = await Promise.all([
    p.contactId ? db.from("contacts").select("first_name, lifecycle_stage").eq("id", p.contactId).eq("org_id", p.orgId).maybeSingle() : { data: null },
    db.from("organizations").select("name").eq("id", p.orgId).maybeSingle(),
    db.from("atendente_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
    db.from("telefonia_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
  ]);
  const chave = (propria?.anthropic_key ?? telefonia?.anthropic_key ?? null) as string | null;
  const nome = primeiroNome(contato?.first_name), daEmpresa = (empresa?.name ?? "") as string;
  const conversa = mensagens.slice(-30).filter((m) => m.body && m.status !== "failed").map((m): FalaDaConversa => ({
    quem: m.direction === "inbound" ? "cliente" : m.automatica && m.automatica !== "sequencia" ? "atendente" : "equipe", texto: m.body!,
  }));
  const ia: Ia | null = chave ? {
    escolher: (x) => escolherCaminho(chave, { config, ...x }),
    conversar: (x) => conversarComIa(chave, { config, empresa: daEmpresa, nome, conversa, agora, ...x }),
  } : null;

  const antes: Estado = {
    bloco: estado.bloco, erros: estado.erros, terminouEm: estado.terminou_em ? new Date(estado.terminou_em) : null,
    dados: Object.fromEntries(Object.entries(objeto(estado.dados)).filter((x): x is [string, string] => typeof x[1] === "string")),
  };
  const entrada: Entrada = mensagemId ? { tipo: "mensagem", texto: novas.map((m) => m.body ?? "").filter(Boolean).join("\n") } : { tipo: "prazo" };
  const r = await andar(config, {
    agora, nome, empresa: daEmpresa, primeira: mensagens.length === novas.length,
    comEquipe: estaComEquipe({ pausadoAte: estado.pausado_ate, liberadoEm: estado.liberado_em, ultimaDaEquipe: daEquipe?.created_at ?? null, pausaHoras: config.equipe.pausa_horas, agora: agora.getTime() }),
    lead: !contato || contato.lifecycle_stage === "lead" || contato.lifecycle_stage === "contacted",
    automaticasHoje: hoje.length, respostasDaIaHoje: hoje.filter((m) => m.automatica === "ia").length,
  }, antes, entrada, ia);
  if (r.calado) return;
  if (r.erroDaIa) await db.rpc("anotar_atendente", { _org: p.orgId, _erro: motivoDaIa(r.erroDaIa) });
  // A IA leva alguns segundos. Se nesse meio tempo alguém escreveu, a resposta já nasceu velha.
  if (ia && (await ler()).at(-1)?.id !== ultima!.id) return;

  // O estado vai ANTES das mensagens: se o envio falhar no meio, a conversa não recomeça do zero.
  await db.from("atendente_conversas").update({
    bloco: r.estado.bloco, erros: r.estado.erros, dados: r.estado.dados, terminou_em: r.estado.terminouEm?.toISOString() ?? null,
    prazo_em: r.esperaMin > 0 ? new Date(agora.getTime() + r.esperaMin * 60_000).toISOString() : null, numero: p.telefone, contact_id: p.contactId,
  }).eq("org_id", p.orgId).eq("telefone", estado.telefone).throwOnError();

  const tipoDo = new Map(config.fluxo.blocos.map((b) => [b.id, b.tipo]));
  const textos = r.passos.filter((x) => x.tipo === "texto");
  let pausas = 0;
  for (const passo of r.passos) {
    if (passo.tipo === "espera") {
      // A função tem hora para acabar: somadas, as pausas não passam disto.
      const ms = Math.min(Number(passo.valor) * 1000 || 0, PAUSAS - pausas);
      pausas += ms;
      if (ms > 0) await new Promise((ok) => setTimeout(ok, ms));
      continue;
    }
    if (passo.tipo !== "texto" && passo.tipo !== "arquivo") {
      const { error } = await db.rpc("acao_do_atendente", { _org: p.orgId, _contato: p.contactId, _tipo: passo.tipo, _valor: passo.valor });
      if (error) throw new Error(error.message);
      continue;
    }
    const daPassagem = !!r.passar && passo === textos.at(-1);
    await enviar(db, p, passo, daPassagem ? "equipe" : tipoDo.get(passo.bloco) ?? "mensagem");
  }
  if (r.passar) {
    const { error } = await db.rpc("passar_para_equipe", { _org: p.orgId, _telefone: p.telefone, _contato: p.contactId, _resumo: [r.passar, r.resumo].filter(Boolean).join("\n\n") });
    if (error) throw new Error(error.message);
  }
}

/** Como o próprio WhatsApp nomeia cada tipo: é assim que o eco do envio volta. */
const NO_WHATSAPP = { imagem: "image", video: "video", audio: "audio", arquivo: "document" } as const;

/** O endereço vale uma hora, o bastante para o WhatsApp baixar. A pasta é a da empresa: caminho de outra não abre. */
async function enderecoDoArquivo(db: Banco, orgId: string, caminho: string): Promise<string> {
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
