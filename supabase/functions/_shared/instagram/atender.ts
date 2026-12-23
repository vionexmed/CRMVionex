/**
 * Os fluxos do Instagram: mensagem no direct, resposta e marcação em story, comentário e live.
 *
 * O caminho da conversa é o mesmo do WhatsApp (`responder` e `andar`). Aqui fica o que é só daqui:
 * qual dos fluxos da empresa responde, e o que o Instagram deixa mandar.
 *
 * Quem só COMENTOU recebe uma mensagem, de texto, e mais nada até responder. É regra da Meta, e
 * `ajustar` é quem a cumpre.
 */
import { comRegistro, enderecoDoArquivo, ESPERA, responder, textoDe, type Banco, type Linha, type Meio, type Mensagem, type Plano } from "../atendente/atender.ts";
import { objeto } from "../atendente/base.ts";
import { nomeDoBotao, numaMensagemSo, respondeA, type Passo } from "../atendente/fluxo.ts";
import { escolherFluxo, novoGatilho, pediuDeProposito, type Evento, type Gatilho } from "../atendente/gatilho.ts";
import { lerConfig, type Config } from "../atendente/regras.ts";
import { BYTES_DA_MENSAGEM, emPedacos, enviarMensagem, responderComentario, seguePerfil, type MensagemDoInstagram } from "./api.ts";
import { acharOuCriarContato, type Conta } from "./contato.ts";
import { travaDaEmpresa } from "../acesso.ts";

type Pessoa = { igsid: string; contactId: string | null };
export type FluxoLigado = { id: string; gatilho: Gatilho; config: Config; erro: string | null };

const DIA = 24 * 3_600_000;
const NO_INSTAGRAM = { imagem: "image", video: "video", audio: "audio", arquivo: "file" } as const;
/** O cartão com botão aceita menos texto que uma mensagem comum. */
const LETRAS_DO_CARTAO = 640;
export const chaveNoInstagram = (igsid: string) => `ig:${igsid}`;

async function fluxosLigados(db: Banco, orgId: string): Promise<FluxoLigado[]> {
  const { data, error } = await db.from("instagram_fluxos").select("id, fluxo, ultimo_erro").eq("org_id", orgId).eq("ligado", true).order("created_at", { ascending: true });
  if (error) console.error("instagram: fluxos não lidos", error.message);
  if (!data?.length || await travaDaEmpresa(db, orgId, "instagram")) return [];
  const { data: ajustes } = await db.from("atendentes").select("config").eq("org_id", orgId).maybeSingle();
  return (data as { id: string; fluxo: unknown; ultimo_erro: string | null }[]).map((f) => {
    // "Só leads" é uma escolha do WhatsApp: aqui quem decide é o gatilho, e há o bloco de condição.
    const config = lerConfig({ ...objeto(ajustes?.config), publico: "todos", fluxo: f.fluxo });
    const gatilho = config.fluxo.gatilho ??= novoGatilho("direct");
    return { id: f.id, gatilho, config, erro: f.ultimo_erro };
  });
}

/**
 * Qual fluxo cuida desta mensagem. Quem está no meio de um continua nele, a não ser que tenha feito de
 * propósito o que começa outro: escreveu a palavra dele, ou respondeu a um story que tem fluxo próprio.
 */
export function qualFluxo(fluxos: FluxoLigado[], estado: Pick<Linha, "bloco" | "fluxo_id">, evento: Evento): { fluxo: FluxoLigado; novo: boolean } | null {
  const atual = estado.bloco ? fluxos.find((f) => f.id === estado.fluxo_id) : undefined;
  const parado = atual?.config.fluxo.blocos.find((b) => b.id === estado.bloco);
  const outro = escolherFluxo(fluxos, evento);
  if (!atual || !parado) return outro && { fluxo: outro, novo: true };
  const doStory = !!outro && evento.tipo !== "direct" && outro.gatilho.tipo === evento.tipo;
  const deProposito = !!outro && pediuDeProposito(outro.gatilho) && !respondeA(parado, evento.texto, "instagram");
  return doStory || deProposito ? { fluxo: outro!, novo: true } : { fluxo: atual, novo: false };
}

/** Alguém escreveu no direct. `toque`: respondeu por um botão, e ninguém toca em dois seguidos. */
export async function atenderDirect(db: Banco, conta: Conta, p: Pessoa & { mensagemId: string; mid: string | null; toque: boolean }): Promise<void> {
  const fluxos = await fluxosLigados(db, conta.orgId);
  if (!fluxos.length) return;
  const agora = new Date().toISOString();
  await db.from("instagram_disparos").update({ respondeu_em: agora }).eq("org_id", conta.orgId).eq("igsid", p.igsid).is("respondeu_em", null).lt("created_at", agora);
  if (!p.toque) await new Promise((r) => setTimeout(r, ESPERA));

  await rodar(db, conta, p, fluxos, (estado, novas) => {
    const diretas = novas.filter((m) => m.message_type !== "comment"), veio = (tipo: string) => diretas.some((m) => m.message_type === tipo);
    const evento: Evento = { tipo: veio("story_mention") ? "story_mencao" : veio("story_reply") ? "story_resposta" : "direct", texto: textoDe(diretas) };
    const x = qualFluxo(fluxos, estado, evento);
    return x && {
      config: x.fluxo.config, fluxoId: x.fluxo.id, novo: x.novo, texto: evento.texto,
      aoResponder: x.novo ? async () => {
        await db.from("instagram_disparos").insert({ org_id: conta.orgId, fluxo_id: x.fluxo.id, evento_id: p.mid ?? p.mensagemId, origem: evento.tipo, igsid: p.igsid, contact_id: p.contactId });
      } : undefined,
    };
  }, p.mensagemId);
}

/** Venceu o prazo de "Não respondeu". Quem chama já reservou a conversa. */
export async function cobrarNoInstagram(db: Banco, conta: Conta, p: Pessoa): Promise<void> {
  const fluxos = await fluxosLigados(db, conta.orgId);
  await rodar(db, conta, p, fluxos, (estado) => {
    const atual = estado.bloco ? fluxos.find((f) => f.id === estado.fluxo_id) : undefined;
    return atual ? { config: atual.config, fluxoId: atual.id } : null;
  }, null);
}

export type Comentario = { pessoa: string; username: string | null; idComentario: string; publicacao: string | null; texto: string; aoVivo: boolean; bruto: unknown };
/** Alguém comentou. Sem fluxo para isso, nada acontece: nem contato nem conversa. */
export async function atenderComentario(db: Banco, conta: Conta, c: Comentario): Promise<void> {
  const fluxos = await fluxosLigados(db, conta.orgId);
  const origem = c.aoVivo ? "live" : "comentario";
  const fluxo = escolherFluxo(fluxos, { tipo: origem, texto: c.texto, publicacao: c.publicacao });
  if (!fluxo) return;

  // Reservar antes de fazer: o Instagram repete o aviso, e a mesma pessoa comenta várias vezes no mesmo post.
  const { data: disparo, error } = await db.from("instagram_disparos")
    .insert({ org_id: conta.orgId, fluxo_id: fluxo.id, evento_id: c.idComentario, origem, publicacao: c.publicacao, igsid: c.pessoa }).select("id").maybeSingle();
  if (error || !disparo) {
    if (error && error.code !== "23505") console.error("instagram: disparo não gravado", error.message);
    return;
  }
  const contactId = await acharOuCriarContato(db, conta, c.pessoa, { username: c.username });
  const { data: gravada } = await db.from("instagram_messages").upsert({
    org_id: conta.orgId, connection_id: conta.conexaoId, contact_id: contactId, direction: "inbound", ig_message_id: c.idComentario,
    from_igsid: c.pessoa, to_igsid: conta.igUserId, body: c.texto, message_type: "comment", status: "delivered", raw: c.bruto,
    // Comentário entra na conversa, e não na conta do que falta ler: num post que viraliza seriam centenas.
    lida_em: new Date().toISOString(),
  }, { onConflict: "org_id,ig_message_id", ignoreDuplicates: true }).select("id").maybeSingle();

  const noDisparo = (campos: Record<string, unknown>) => db.from("instagram_disparos").update(campos).eq("id", disparo.id).eq("org_id", conta.orgId);
  if (!gravada) { await noDisparo({ erro: "O comentário não foi gravado." }); return; }
  const r = await rodar(db, conta, { igsid: c.pessoa, contactId }, [fluxo], () => ({ config: fluxo.config, fluxoId: fluxo.id, novo: true, texto: c.texto }), gravada.id, c.idComentario);
  // Calado (a conversa é da equipe) não é disparo: não conta, e o próximo comentário vale.
  if (r.respondeu === false) await db.from("instagram_disparos").delete().eq("id", disparo.id).eq("org_id", conta.orgId);
  else await noDisparo({ contact_id: contactId, ...(r.respondeu === null ? { erro: r.erro } : {}) });
}

async function rodar(
  db: Banco, conta: Conta, p: Pessoa, fluxos: FluxoLigado[],
  planejar: (estado: Linha, novas: Mensagem[]) => Plano | null, mensagemId: string | null, comentario?: string,
): Promise<{ respondeu: boolean | null; erro: string | null }> {
  let plano: Plano | null = null, erro: string | null = null;
  // Falhou antes de saber qual: quem administra precisa ver em algum lugar.
  const qual = () => fluxos.find((f) => f.id === plano?.fluxoId) ?? fluxos[0];
  const anotar = async (texto: string | null) => {
    if (fluxos.length) await db.from("instagram_fluxos").update({ ultimo_erro: texto?.slice(0, 300) ?? null }).eq("id", qual().id).eq("org_id", conta.orgId);
  };
  const conversa = { orgId: conta.orgId, telefone: chaveNoInstagram(p.igsid), contactId: p.contactId };
  const meio = noInstagram(db, conta, p, async (texto) => { erro = texto; await anotar(texto); }, comentario);
  const respondeu = await comRegistro(meio, () => responder(db, conversa, meio, (estado, novas) => (plano = planejar(estado, novas)), mensagemId, !!comentario));
  if (respondeu && !erro && qual().erro) await anotar(null);
  if (meio.outraPessoa()) {
    // O direct saiu para outro número da mesma pessoa: é por ele que a resposta dela vai chegar.
    const igsid = meio.outraPessoa()!;
    if (p.contactId) await db.from("contacts").update({ instagram_igsid: igsid }).eq("id", p.contactId).eq("org_id", conta.orgId);
    await db.from("atendente_conversas").update({ telefone: chaveNoInstagram(igsid), numero: chaveNoInstagram(igsid) }).eq("org_id", conta.orgId).eq("telefone", conversa.telefone);
  }
  return { respondeu, erro };
}

/** O Instagram, para `responder`. `comentario`: de qual comentário nasceu esta conversa. */
function noInstagram(db: Banco, conta: Conta, p: Pessoa, anotarErro: (erro: string) => Promise<void>, comentario?: string): Meio & { outraPessoa: () => string | null } {
  const cred = { accessToken: conta.accessToken, igUserId: conta.igUserId };
  /** A primeira mensagem de um comentário vai endereçada a ele, e não à pessoa. */
  let peloComentario = comentario, umaSo = false, outra: string | null = null;
  const janelaAberta = (mensagens: Mensagem[]) => mensagens.some((m) => m.direction === "inbound" && m.message_type !== "comment" && Date.now() - Date.parse(m.created_at) < DIA);

  const registrar = async (campos: Record<string, unknown>) => {
    const { error } = await db.from("instagram_messages").upsert({
      org_id: conta.orgId, connection_id: conta.conexaoId, contact_id: p.contactId, user_id: null, direction: "outbound",
      from_igsid: conta.igUserId, to_igsid: p.igsid, ...campos,
    }, { onConflict: "org_id,ig_message_id" });
    if (error) console.error("instagram: mensagem não gravada", error.message);
  };
  /** Tenta as formas em ordem: se o Instagram recusar os botões, a pergunta ainda chega por escrito. */
  const mandar = async (formas: { message: MensagemDoInstagram; corpo: string | null; eco: string; tipo: string }[], automatica: string) => {
    const { data: temCota } = await db.rpc("reserve_instagram_send", { _connection_id: conta.conexaoId });
    if (temCota !== true) throw new Error("A conta do Instagram chegou ao limite de envios de hoje.");
    for (const [i, { message, corpo, eco, tipo }] of formas.entries()) {
      // Antes de enviar: é por isto que o banco reconhece o eco da própria mensagem.
      await db.rpc("anotar_envio_do_atendente", { _org: conta.orgId, _telefone: chaveNoInstagram(p.igsid), _texto: eco, _modulo: automatica });
      const r = await enviarMensagem(cred, peloComentario ? { comment_id: peloComentario } : { id: p.igsid }, message);
      if (!r.ok && i < formas.length - 1) continue;
      await registrar({ body: corpo, message_type: tipo, automatica, ig_message_id: r.ok ? r.idMensagem : null, status: r.ok ? "sent" : "failed", error_message: r.ok ? null : r.erro.slice(0, 500) });
      if (!r.ok) throw new Error(r.erro);
      peloComentario = undefined;
      if (r.pessoa && r.pessoa !== p.igsid) outra = r.pessoa;
      return;
    }
  };
  const porEscrito = (t: string) => ({ message: { text: t }, corpo: t, eco: t, tipo: "text" });
  const cabe = (texto: string) => { const x = emPedacos(texto); return umaSo && x.length > 1 ? [`${emPedacos(texto, BYTES_DA_MENSAGEM - 3)[0]}…`] : x; };
  const escrever = async (texto: string, automatica: string) => { for (const t of cabe(texto)) await mandar([porEscrito(t)], automatica); };

  return {
    outraPessoa: () => outra,
    anotarErro,
    ler: async () => {
      const base = db.from("instagram_messages").select("id, direction, body, status, created_at, automatica, message_type").eq("org_id", conta.orgId);
      const { data, error } = await (p.contactId ? base.eq("contact_id", p.contactId) : base.or(`from_igsid.eq.${p.igsid},to_igsid.eq.${p.igsid}`))
        .order("created_at", { ascending: false }).limit(60);
      if (error) throw new Error(error.message);
      return ((data ?? []) as Mensagem[]).reverse();
    },
    segue: () => seguePerfil(cred, p.igsid),
    ajustar: (passos, mensagens) => {
      if (janelaAberta(mensagens)) return passos;
      if (!comentario) return passos.filter((x) => x.tipo !== "texto" && x.tipo !== "arquivo" && x.tipo !== "espera");
      umaSo = true;
      return numaMensagemSo(passos);
    },
    enviar: async (passo: Passo, automatica: string) => {
      const { arquivo, botoes, link } = passo;
      if (passo.tipo === "publico") {
        if (!comentario) return;
        const r = await responderComentario(cred, comentario, passo.valor);
        await registrar({ body: passo.valor, message_type: "comment_reply", automatica: "publico", ig_message_id: r.ok ? r.idMensagem : null, status: r.ok ? "sent" : "failed", error_message: r.ok ? null : r.erro.slice(0, 500) });
        // O direct ainda pode ir: a falha fica anotada, e a conversa segue.
        if (!r.ok) await anotarErro(`A resposta pública não saiu: ${r.erro}`);
        return;
      }
      if (arquivo) {
        const tipo = NO_INSTAGRAM[arquivo.tipo], url = await enderecoDoArquivo(db, conta.orgId, arquivo.caminho);
        await mandar([{ message: { attachment: { type: tipo, payload: { url } } }, corpo: null, eco: `[${tipo}]`, tipo }], automatica);
        // Aqui arquivo não tem legenda: o texto dele vai em seguida.
        if (passo.valor) await escrever(passo.valor, automatica);
        return;
      }
      if (link && link.texto.length <= LETRAS_DO_CARTAO) {
        const message: MensagemDoInstagram = { attachment: { type: "template", payload: { template_type: "button", text: link.texto || link.nome, buttons: [{ type: "web_url", url: link.url, title: link.nome }] } } };
        await mandar([{ message, corpo: passo.valor, eco: "[template]", tipo: "text" }, porEscrito(cabe(passo.valor)[0])], automatica);
        return;
      }
      if (botoes) {
        const titulos = botoes.nomes.map((n) => nomeDoBotao(n, botoes.nomes.length, "instagram"));
        // Dois botões iguais depois do corte: por escrito dá para diferenciar.
        if (new Set(titulos).size === titulos.length) {
          const partes = cabe(botoes.texto), pergunta = partes.pop() ?? "";
          for (const t of partes) await mandar([porEscrito(t)], automatica);
          const numerada = `${pergunta}\n\n${botoes.nomes.map((n, i) => `${i + 1}. ${n}`).join("\n")}`;
          await mandar([
            { message: { text: pergunta, quick_replies: titulos.map((title) => ({ content_type: "text", title, payload: title })) }, corpo: numerada, eco: pergunta, tipo: "text" },
            porEscrito(cabe(numerada)[0]),
          ], automatica);
          return;
        }
      }
      await escrever(passo.valor, automatica);
    },
  };
}
