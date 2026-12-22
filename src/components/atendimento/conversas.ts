import type { CanalAtendimento, ContatoDoAtendimento, MensagemUnificada } from "@/lib/api/atendimento";
import { chaveDoDia, formatarDataCurta, formatarHora } from "@/lib/formato";
import { formatarTelefone } from "@/lib/contato-formato";

/**
 * As regras do Atendimento, sem React: quem é a mesma conversa, para onde vai a
 * resposta e quando o canal deixa responder.
 */

export const CANAIS: CanalAtendimento[] = ["email", "whatsapp", "instagram"];
export type Filtro = CanalAtendimento | "todos";
export type Fila = "todas" | "nao-lidas" | "aguardando" | "minhas" | "sem-responsavel";

export type Conversa = {
  /** `canal:contact_id` ou `canal:identidade`. O canal faz parte da chave. */
  key: string;
  canal: CanalAtendimento;
  contact_id: string | null;
  /** Para onde a resposta vai: o endereço que a pessoa usou por ÚLTIMO. */
  identidade: string;
  contato: ContatoDoAtendimento | null;
  /** Em ordem do tempo, da mais antiga para a mais nova. */
  mensagens: MensagemUnificada[];
  ultima: MensagemUnificada;
  ultimo_assunto: string | null;
  ultima_entrada_em: string | null;
  deal_id: string | null;
  nao_lidas: number;
  /** A última palavra foi da pessoa: alguém precisa responder. */
  aguardando: boolean;
};

/**
 * O endereço do outro lado numa forma só.
 *
 * O provedor manda o mesmo celular como `+55 11 98765-4321`, `5511987654321` e,
 * nos números antigos, sem o nono dígito. Comparar o texto cru abria duas ou três
 * conversas da mesma pessoa. É a mesma regra de `telefone_canonico`, no banco: lá e aqui,
 * o número digitado sem o 55 é brasileiro.
 */
export function identidadeCanonica(canal: CanalAtendimento, identidade: string): string {
  if (canal !== "whatsapp") return identidade.trim().toLowerCase();
  let digitos = identidade.replace(/\D/g, "");
  if (/^[1-9][1-9](9\d{8}|[2-9]\d{7})$/.test(digitos)) digitos = `55${digitos}`;
  return /^55[1-9]\d[6-9]\d{7}$/.test(digitos) ? `${digitos.slice(0, 4)}9${digitos.slice(4)}` : digitos;
}

/**
 * Junta as mensagens em conversas, da mais recente para a mais antiga.
 *
 * Mensagem sem contato entra na conversa do contato quando o endereço é o mesmo:
 * quem foi cadastrado no meio do caminho tinha o histórico partido em dois.
 */
export function montarConversas(
  mensagens: MensagemUnificada[],
  contatos: Record<string, ContatoDoAtendimento>,
): Conversa[] {
  const ordenadas = [...mensagens].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const donoDoEndereco = new Map<string, string>();
  for (const m of ordenadas) {
    if (m.contact_id && m.identidade) donoDoEndereco.set(`${m.canal}:${identidadeCanonica(m.canal, m.identidade)}`, m.contact_id);
  }

  const mapa = new Map<string, Conversa>();
  for (const m of ordenadas) {
    const endereco = identidadeCanonica(m.canal, m.identidade);
    const contactId = m.contact_id ?? donoDoEndereco.get(`${m.canal}:${endereco}`) ?? null;
    const key = `${m.canal}:${contactId ?? endereco}`;
    const entrada = m.direction === "inbound";
    let c = mapa.get(key);
    if (!c) {
      c = {
        key, canal: m.canal, contact_id: contactId, identidade: m.identidade,
        contato: contactId ? contatos[contactId] ?? null : null,
        mensagens: [], ultima: m, ultimo_assunto: null, ultima_entrada_em: null,
        deal_id: null, nao_lidas: 0, aguardando: false,
      };
      mapa.set(key, c);
    }
    c.mensagens.push(m);
    c.ultima = m;
    c.aguardando = entrada;
    if (m.assunto) c.ultimo_assunto = m.assunto;
    if (m.deal_id) c.deal_id = m.deal_id;
    if (entrada) {
      c.ultima_entrada_em = m.created_at;
      if (!m.lido) c.nao_lidas += 1;
    }
    // Responde-se para onde a pessoa escreveu por último. Valia o endereço da
    // PRIMEIRA mensagem, e quem trocou de número recebia a resposta no antigo.
    if (m.identidade && (entrada || !c.ultima_entrada_em)) c.identidade = m.identidade;
  }
  return [...mapa.values()].sort((a, b) => b.ultima.created_at.localeCompare(a.ultima.created_at));
}

/**
 * Como chamar quem está do outro lado. Sem nome, depende do canal: mostrar o
 * IGSID cru seria pôr "17841400000000000" na lista, que não identifica ninguém.
 */
export function rotuloDaConversa(c: Conversa): string {
  if (c.contato?.nome) return c.contato.nome;
  if (c.canal === "instagram") {
    return c.contato?.instagram_username ? `@${c.contato.instagram_username}` : "Instagram (sem nome)";
  }
  if (c.canal === "whatsapp") return formatarTelefone(c.identidade) || "Número desconhecido";
  return c.identidade || "Sem remetente";
}

const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filtrarConversas(conversas: Conversa[], f: { canal: Filtro; fila: Fila; busca: string; eu?: string | null }): Conversa[] {
  const q = semAcento(f.busca.trim());
  const digitos = q.replace(/\D/g, "");
  return conversas.filter((c) => {
    if (f.canal !== "todos" && c.canal !== f.canal) return false;
    if (f.fila === "nao-lidas" && c.nao_lidas === 0) return false;
    if (f.fila === "aguardando" && !c.aguardando) return false;
    if (f.fila === "minhas" && (!f.eu || c.contato?.owner_id !== f.eu)) return false;
    if (f.fila === "sem-responsavel" && c.contato?.owner_id) return false;
    if (!q) return true;
    if ([rotuloDaConversa(c), c.identidade, c.contato?.email ?? ""].some((t) => semAcento(t).includes(q))) return true;
    if (c.canal === "whatsapp" && digitos.length >= 4 && c.identidade.replace(/\D/g, "").includes(digitos)) return true;
    return c.mensagens.some((m) => semAcento(`${m.assunto ?? ""} ${m.texto ?? ""}`).includes(q));
  });
}

/**
 * Quem respondeu, para a equipe que divide o mesmo número. Nulo quando foi quem está
 * olhando (a tela diz "Você") ou quando não dá para saber.
 */
export function autorDaMensagem(m: MensagemUnificada, eu: string | null, nomes: Record<string, string>): string | null {
  if (m.direction !== "outbound" || !m.user_id || m.user_id === eu) return null;
  return nomes[m.user_id] ?? null;
}

/** O começo da linha na lista: "Você: ", "Ana: " ou, sem saber quem, "Equipe: ". */
export function prefixoDaUltima(m: MensagemUnificada, eu: string | null, nomes: Record<string, string>): string {
  if (m.direction !== "outbound") return "";
  if (m.user_id && m.user_id === eu) return "Você: ";
  const autor = autorDaMensagem(m, eu, nomes);
  return `${autor ? autor.split(" ")[0] : "Equipe"}: `;
}

/** Hora se for hoje, "Ontem", ou a data. */
export function quandoNaLista(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const dia = chaveDoDia(d);
  if (dia === chaveDoDia(agora)) return formatarHora(d);
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  return dia === chaveDoDia(ontem) ? "Ontem" : formatarDataCurta(d);
}

/** O título do dia dentro da conversa. */
export function tituloDoDia(iso: string, agora = new Date()): string {
  const d = new Date(iso);
  const dia = chaveDoDia(d);
  if (dia === chaveDoDia(agora)) return "Hoje";
  const ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  if (dia === chaveDoDia(ontem)) return "Ontem";
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long", day: "numeric", month: "long",
    ...(d.getFullYear() === agora.getFullYear() ? {} : { year: "numeric" }),
  }).format(d);
}

/**
 * Estado da janela de resposta, por canal.
 *
 * `podeEnviar` libera o campo e `aviso` explica quando ele está bloqueado: campo
 * desabilitado sem explicação faz a pessoa achar que a tela quebrou.
 * `precisaDeModelo` é o caso do WhatsApp fora das 24h, que tem saída.
 *
 * `whatsappLivre` é o número conectado por QR code: a janela é da API oficial, e bloquear
 * ali pedia um modelo que essa conexão nem tem.
 */
export function janelaDaConversa(c: Conversa | null, agora = Date.now(), whatsappLivre = false): { podeEnviar: boolean; aviso: string | null; precisaDeModelo: boolean } {
  const fechada = (aviso: string | null, precisaDeModelo = false) => ({ podeEnviar: false, aviso, precisaDeModelo });
  const aberta = (aviso: string | null = null) => ({ podeEnviar: true, aviso, precisaDeModelo: false });
  if (!c) return fechada(null);

  if (c.canal === "email") {
    // E-mail não tem janela: é o único dos três que aceita iniciar conversa.
    return c.identidade ? aberta() : fechada("Esta conversa não tem endereço de resposta.");
  }
  if (c.canal === "instagram" && !c.contact_id) {
    return fechada("Esta conversa ainda não está ligada a um contato, e o Instagram só envia para contatos cadastrados.");
  }

  const horas = c.ultima_entrada_em ? (agora - new Date(c.ultima_entrada_em).getTime()) / 3_600_000 : Infinity;
  if (c.canal === "whatsapp") {
    if (whatsappLivre || horas < 24) return aberta();
    return fechada(
      c.ultima_entrada_em
        ? "A última mensagem recebida tem mais de 24 horas. Para retomar a conversa, o WhatsApp exige um modelo aprovado."
        : "Ainda não chegou mensagem deste número. Para iniciar a conversa, o WhatsApp exige um modelo aprovado.",
      true,
    );
  }
  if (!c.ultima_entrada_em) return fechada("Ainda não chegou mensagem desta pessoa, e o Instagram só permite responder.");
  if (horas < 24) return aberta();
  if (horas < 24 * 7) return aberta("Passou de 24 horas. A resposta vai marcada como atendimento humano, que o Instagram aceita até 7 dias.");
  return fechada("Passou de 7 dias, e o Instagram não permite mais responder. Retome por WhatsApp ou e-mail.");
}

/** O assunto da resposta: "Re:" uma vez só. */
export function assuntoDaResposta(assunto: string | null): string {
  const a = assunto?.trim();
  if (!a) return "Re: sua mensagem";
  return /^re:/i.test(a) ? a : `Re: ${a}`;
}

/**
 * Rótulo para mensagem sem texto. Sem isto a bolha aparece VAZIA, e bolha vazia
 * parece defeito da tela, não "chegou uma foto".
 */
export function descricaoDeAnexo(tipo: string): string {
  const mapa: Record<string, string> = {
    image: "Imagem", video: "Vídeo", audio: "Áudio", voice: "Áudio", sticker: "Figurinha",
    file: "Arquivo", document: "Documento", location: "Localização", contacts: "Contato",
    share: "Publicação compartilhada", ig_reel: "Reel",
    story_mention: "Mencionou você num story", story_reply: "Respondeu ao seu story",
    template: "Modelo aprovado", unsupported: "Conteúdo não suportado",
  };
  return mapa[tipo] ?? "Mensagem sem texto";
}

/** `boas_vindas` é o nome técnico; na tela, "Boas vindas". */
export const nomeDoModelo = (nome: string) => nome.charAt(0).toUpperCase() + nome.slice(1).replace(/_/g, " ");

/** `[template:boas_vindas]` é como o envio registra um modelo. */
export function textoDaMensagem(m: MensagemUnificada): { texto: string; apagado: boolean } {
  const modelo = m.texto?.match(/^\[template:(.+)\]$/)?.[1];
  if (modelo) return { texto: `Modelo enviado: ${nomeDoModelo(modelo)}`, apagado: true };
  return m.texto ? { texto: m.texto, apagado: false } : { texto: descricaoDeAnexo(m.message_type), apagado: true };
}

const INICIO_DA_CITACAO = [
  /^\s*(em|on)\s.{5,120}\s(escreveu|wrote)\s*:\s*$/im,
  /^\s*-{2,}\s*(mensagem original|original message|mensagem encaminhada|forwarded message)\s*-{2,}\s*$/im,
  /^_{10,}\s*$/m,
];

/** O que a pessoa escreveu, com quebras de linha e sem o histórico citado embaixo. */
export function corpoEmTexto(html: string | null): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, head, title, .gmail_quote, blockquote, #divRplyFwdMsg, #divRplyFwdMsg ~ *").forEach((n) => n.remove());
  doc.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  doc.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6").forEach((n) => n.append("\n"));
  let texto = (doc.body.textContent ?? "").replace(/\u00a0/g, " ");
  for (const re of INICIO_DA_CITACAO) {
    const i = texto.search(re);
    if (i > 0) texto = texto.slice(0, i);
  }
  return texto.replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* ── Modelos do WhatsApp ───────────────────────────────────────────────────── */

export type ModeloDoWhatsApp = { nome: string; idioma: string; corpo: string; variaveis: number };

/**
 * Só os modelos que dá para enviar daqui: aprovados, com corpo de texto e sem
 * cabeçalho de mídia (que pediria um arquivo) nem botão com endereço variável.
 */
export function modelosUtilizaveis(linhas: { name: string; language: string; status: string | null; components: unknown }[]): ModeloDoWhatsApp[] {
  type Parte = { type?: string; format?: string; text?: string; buttons?: { url?: string }[] };
  return linhas.flatMap((l) => {
    const partes = Array.isArray(l.components) ? (l.components as Parte[]) : [];
    const corpo = partes.find((p) => p.type?.toUpperCase() === "BODY")?.text;
    const cabecalho = partes.find((p) => p.type?.toUpperCase() === "HEADER");
    const botaoVariavel = partes.some((p) => p.buttons?.some((b) => b.url?.includes("{{")));
    const cabecalhoSimples = !cabecalho || (cabecalho.format?.toUpperCase() === "TEXT" && !cabecalho.text?.includes("{{"));
    if (l.status?.toUpperCase() !== "APPROVED" || !corpo || !cabecalhoSimples || botaoVariavel) return [];
    return [{ nome: l.name, idioma: l.language, corpo, variaveis: new Set(corpo.match(/\{\{\s*\d+\s*\}\}/g) ?? []).size }];
  }).sort((a, b) => a.nome.localeCompare(b.nome));
}

export const preencherModelo = (corpo: string, valores: string[]) =>
  corpo.replace(/\{\{\s*(\d+)\s*\}\}/g, (marca, n) => valores[Number(n) - 1]?.trim() || marca);
