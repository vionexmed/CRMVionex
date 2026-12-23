/**
 * Responde a uma mensagem que chegou pelo WhatsApp.
 *
 * A regra de ouro: na dúvida, calar e deixar para a equipe. Falha aqui nunca pode derrubar o
 * recebimento da mensagem, e uma pessoa que entrou na conversa sempre vence o atendente.
 */
import { carregarCredencial, conexaoParaEnviar, LIMITE_ATINGIDO, origemDa, reservarEnvio, resolverProvedor } from "../whatsapp/index.ts";
import { motivoDaIa, perguntarParaIa, type FalaDaConversa } from "./ia.ts";
import { assinatura, decidir, estaComEquipe, lerConfig, primeiroNome, type Modulo } from "./regras.ts";

// deno-lint-ignore no-explicit-any
type Banco = any;
type Mensagem = { id: string; direction: string; body: string | null; status: string; created_at: string; automatica: string | null };

/** Quem escreve "oi", "tudo bem?" e "queria saber o preço" em três mensagens recebe UMA resposta. */
const ESPERA = 6_000;
const HORA = 3_600_000;

export async function atender(db: Banco, p: { orgId: string; mensagemId: string; telefone: string; contactId: string | null }): Promise<void> {
  const { data: atendente } = await db.from("atendentes").select("ligado, config").eq("org_id", p.orgId).maybeSingle();
  if (!atendente?.ligado) return;
  await new Promise((r) => setTimeout(r, ESPERA));
  try {
    await responder(db, p, atendente.config);
  } catch (e) {
    console.error("atendente", e instanceof Error ? e.message : e);
    await db.rpc("anotar_atendente", { _org: p.orgId, _erro: motivoDaIa(e) });
  }
}

async function responder(db: Banco, p: { orgId: string; mensagemId: string; telefone: string; contactId: string | null }, gravado: unknown) {
  const config = lerConfig(gravado);
  const ler = async (): Promise<Mensagem[]> => {
    const base = db.from("whatsapp_messages").select("id, direction, body, status, created_at, automatica").eq("org_id", p.orgId);
    const { data, error } = await (p.contactId ? base.eq("contact_id", p.contactId) : base.or(`from_number.eq.${p.telefone},to_number.eq.${p.telefone}`))
      .order("created_at", { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    return ((data ?? []) as Mensagem[]).reverse();
  };

  const mensagens = await ler();
  // Chegou outra depois desta, ou alguém já respondeu: quem veio por último cuida.
  if (mensagens.at(-1)?.id !== p.mensagemId) return;
  const { data: reservas, error: naoReservou } = await db.rpc("reservar_atendimento", { _org: p.orgId, _telefone: p.telefone, _mensagem: p.mensagemId });
  if (naoReservou) throw new Error(naoReservou.message);
  const estado = reservas?.[0];
  if (!estado) return;

  const agora = new Date();
  const ha = (m: Mensagem) => agora.getTime() - Date.parse(m.created_at);
  const ultimaSaida = mensagens.findLastIndex((m) => m.direction === "outbound");
  const novas = mensagens.slice(ultimaSaida + 1).filter((m) => ha(m) < HORA);
  const anterior = mensagens[mensagens.length - novas.length - 1];
  const daEquipe = mensagens.findLast((m) => m.direction === "outbound" && !m.automatica && m.status !== "failed");
  const hoje = mensagens.filter((m) => m.direction === "outbound" && m.automatica && m.automatica !== "sequencia" && ha(m) < 24 * HORA);

  const [{ data: contato }, { data: empresa }, { data: propria }, { data: telefonia }] = await Promise.all([
    p.contactId ? db.from("contacts").select("first_name, lifecycle_stage").eq("id", p.contactId).eq("org_id", p.orgId).maybeSingle() : { data: null },
    db.from("organizations").select("name").eq("id", p.orgId).maybeSingle(),
    db.from("atendente_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
    db.from("telefonia_secrets").select("anthropic_key").eq("org_id", p.orgId).maybeSingle(),
  ]);
  const chave = (propria?.anthropic_key ?? telefonia?.anthropic_key ?? null) as string | null;
  const nome = primeiroNome(contato?.first_name), daEmpresa = (empresa?.name ?? "") as string;

  const d = decidir(config, {
    texto: novas.map((m) => m.body ?? "").filter(Boolean).join("\n"), agora, nome, empresa: daEmpresa,
    diasParada: anterior ? ha(anterior) / (24 * HORA) : null,
    comEquipe: estaComEquipe({ pausadoAte: estado.pausado_ate, liberadoEm: estado.liberado_em, ultimaDaEquipe: daEquipe?.created_at ?? null, pausaHoras: config.equipe.pausa_horas, agora: agora.getTime() }),
    lead: !contato || contato.lifecycle_stage === "lead" || contato.lifecycle_stage === "contacted",
    menuAberto: !!estado.menu_em && agora.getTime() - Date.parse(estado.menu_em) < 24 * HORA, errosDeMenu: estado.erros_de_menu,
    avisadoEm: estado.avisado_em ? new Date(estado.avisado_em) : null,
    automaticasHoje: hoje.length, respostasDaIaHoje: hoje.filter((m) => m.automatica === "ia").length, iaDisponivel: !!chave,
  });
  if (d.calado) return;

  let texto = d.texto, resumo = "";
  let passar = d.passar;
  const modulos: Modulo[] = [...d.modulos];
  if (d.ia) {
    const conversa = mensagens.slice(-30).filter((m) => m.body && m.status !== "failed").map((m): FalaDaConversa => ({
      quem: m.direction === "inbound" ? "cliente" : m.automatica && m.automatica !== "sequencia" ? "atendente" : "equipe", texto: m.body!,
    }));
    try {
      const r = await perguntarParaIa(chave!, { config, empresa: daEmpresa, nome, conversa, instrucao: d.ia.instrucao, jaDisse: d.texto, agora });
      texto = [d.texto, r.resposta].filter(Boolean).join("\n\n");
      modulos.push("ia");
      if (r.passar) { passar = "A IA passou a conversa."; resumo = r.resumo; modulos.push("equipe"); }
    } catch (e) {
      // Sem a IA a pessoa não fica no vácuo: a equipe assume, e quem administra vê o motivo.
      await db.rpc("anotar_atendente", { _org: p.orgId, _erro: motivoDaIa(e) });
      passar = "A IA não conseguiu responder.";
      texto = [d.texto, config.equipe.texto].filter(Boolean).join("\n\n");
      modulos.push("equipe");
    }
    // A IA leva alguns segundos. Se nesse meio tempo alguém escreveu, a resposta já nasceu velha.
    if ((await ler()).at(-1)?.id !== p.mensagemId) return;
  }

  if (texto) await enviar(db, p, texto, assinatura(modulos));
  await db.from("atendente_conversas").update({
    menu_em: d.menuAberto ? agora.toISOString() : null, erros_de_menu: d.errosDeMenu, ...(d.avisou ? { avisado_em: agora.toISOString() } : {}),
  }).eq("org_id", p.orgId).eq("telefone", estado.telefone).throwOnError();
  if (passar) {
    const { error } = await db.rpc("passar_para_equipe", { _org: p.orgId, _telefone: p.telefone, _contato: p.contactId, _resumo: [passar, resumo].filter(Boolean).join("\n\n") });
    if (error) throw new Error(error.message);
  }
}

async function enviar(db: Banco, p: { orgId: string; telefone: string; contactId: string | null }, texto: string, automatica: Modulo) {
  const conexao = await conexaoParaEnviar(db, { orgId: p.orgId, userId: null, contactId: p.contactId, para: p.telefone });
  const credencial = conexao ? await carregarCredencial(db, p.orgId) : null;
  if (!conexao || !credencial?.ok) throw new Error("O WhatsApp da empresa não está conectado.");
  if (!(await reservarEnvio(db, conexao.id))) throw new Error(LIMITE_ATINGIDO);

  // Antes de enviar: é por isto que o banco reconhece o eco da própria mensagem.
  await db.rpc("anotar_envio_do_atendente", { _org: p.orgId, _telefone: p.telefone, _texto: texto, _modulo: automatica });
  const r = await resolverProvedor(credencial.cred.provider).enviarTexto(credencial.cred, { origem: origemDa(conexao), para: p.telefone }, texto);
  const { error } = await db.from("whatsapp_messages").upsert({
    org_id: p.orgId, contact_id: p.contactId, connection_id: conexao.id, user_id: null, direction: "outbound",
    from_number: conexao.display_phone_number ?? "", to_number: p.telefone, body: texto, message_type: "text", automatica,
    wa_message_id: r.idMensagem, status: r.ok ? "sent" : "failed", error_message: r.ok ? null : (r.erro ?? "").slice(0, 500), raw: r.bruto,
  }, { onConflict: "org_id,wa_message_id" });
  if (error) console.error("atendente: mensagem não gravada", error.message);
  if (!r.ok) throw new Error(r.erro ?? "O WhatsApp recusou a resposta.");
  await db.rpc("anotar_atendente", { _org: p.orgId });
}
