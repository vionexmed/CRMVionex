import { supabase } from "@/integrations/supabase/client";
import { BLOCO, buscarEmBlocos } from "@/lib/paginar";
import { textoParaHtml } from "@/lib/email-composto";
import { erroDaFuncao } from "@/lib/erro-supabase";

/**
 * A leitura e o envio do Atendimento — os TRÊS canais num lugar só.
 *
 * A tela era três: `/conversations` (WhatsApp), `/instagram` e `/inbox`
 * (e-mail). Quem atende precisava ADIVINHAR em qual delas a conversa estava, e
 * a mesma pessoa escrevendo por dois canais aparecia em dois lugares sem nada
 * ligando um ao outro.
 *
 * O banco já estava pronto para isto e ninguém usava: a view
 * `mensagens_do_atendimento` UNE WhatsApp e Instagram com uma coluna `canal`, e
 * `canais_do_atendimento` diz quais estão conectados sem abrir a credencial.
 * O e-mail fica de fora da view -- ele mora em `emails`, tem assunto, corpo em
 * HTML e uma rota de envio própria -- então a junção dos três acontece aqui, e
 * não na tela.
 *
 * TUDO PAGINADO. O PostgREST corta em 1000 linhas em silêncio, e numa lista
 * misturada o corte é pior que o normal: some a conversa MAIS RECENTE de um
 * canal por causa de conversa velha de outro, e não há nada na tela dizendo
 * que faltou algo.
 */

export type CanalAtendimento = "email" | "whatsapp" | "instagram";

/** O rótulo que vai para a tela. Nunca a cor sozinha — ver `Atendimento.tsx`. */
export const ROTULO_CANAL: Record<CanalAtendimento, string> = {
  email: "E-mail",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
};

/**
 * Uma mensagem, qualquer que seja o canal.
 *
 * `identidade` é o outro lado da conversa já resolvido: telefone no WhatsApp,
 * IGSID no Instagram, endereço no e-mail. Resolver aqui é o que permite a lista
 * tratar os três iguais sem repetir o ternário em cada uso.
 */
export type MensagemUnificada = {
  id: string;
  canal: CanalAtendimento;
  contact_id: string | null;
  deal_id: string | null;
  direction: "inbound" | "outbound";
  identidade: string;
  /** Texto puro. No e-mail vem nulo: o corpo é buscado ao abrir (`corposDeEmail`). */
  texto: string | null;
  assunto: string | null;
  message_type: string;
  status: string;
  created_at: string;
  /** Mensagem recebida que alguém já abriu. Enviada é sempre lida. */
  lido: boolean;
  /** Quem da equipe escreveu (ou, no e-mail, de quem é a caixa). Nulo quando saiu por fora do CRM. */
  user_id: string | null;
  /** Só no e-mail: o id da mensagem no Gmail. */
  message_id?: string | null;
};

export type ContatoDoAtendimento = {
  id: string;
  nome: string;
  email: string | null;
  phone: string | null;
  instagram_username: string | null;
  /** O responsável: quem da equipe cuida desta pessoa. */
  owner_id: string | null;
};

/**
 * O teto de cada canal, e ele é POR CANAL de propósito.
 *
 * Um teto único sobre a lista misturada faria o canal movimentado empurrar o
 * calmo para fora — e-mail antigo sumindo porque o WhatsApp teve um dia cheio.
 * Cada canal traz o próprio pedaço recente, e a junção acontece depois.
 */
const TETO_MENSAGENS = 2000;
const TETO_EMAILS = 1000;

/** Contato por lote: uma URL com mil ids não passa, e `.in()` vai na query. */
const LOTE_DE_IDS = 200;
const LOTE_DE_CORPOS = 50;

type LinhaDaView = {
  id: string | null;
  user_id: string | null;
  canal: string | null;
  contact_id: string | null;
  deal_id: string | null;
  direction: string | null;
  de: string | null;
  para: string | null;
  body: string | null;
  message_type: string | null;
  status: string | null;
  created_at: string | null;
  lida_em?: string | null;
};

type LinhaDeEmail = {
  id: string;
  user_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  direction: string | null;
  subject: string | null;
  from_email: string | null;
  to_emails: string[] | null;
  status: string | null;
  is_read: boolean | null;
  is_spam: boolean | null;
  is_trashed: boolean | null;
  sent_at: string | null;
  created_at: string | null;
  synced_from: string | null;
  message_id: string | null;
};

/*
 * SEM `body_html`. Mil corpos de e-mail (boletim, assinatura com imagem embutida)
 * são dezenas de megabytes: era o que fazia a tela demorar e travar ao abrir. A
 * lista vive do assunto; o corpo vem só das mensagens que a tela vai mostrar.
 */
const COLUNAS_DE_EMAIL =
  "id, user_id, contact_id, deal_id, direction, subject, from_email, to_emails, " +
  "status, is_read, is_spam, is_trashed, sent_at, created_at, synced_from, message_id";

const COLUNAS_DA_VIEW =
  "id, user_id, canal, contact_id, deal_id, direction, de, para, body, message_type, status, created_at";

/** `lida_em` entrou na view em 20261222130000. Fica falso se o banco ainda não a tiver. */
let viewTemLeitura = true;
const semColuna = (e: unknown) => (e as { code?: string } | null)?.code === "42703";

export const atendimentoApi = {
  /**
   * WhatsApp e Instagram, pela view.
   *
   * DESC no banco e reversão no fim: com ASC o teto traria as mensagens mais
   * ANTIGAS da organização e a tela abriria vazia numa base grande. O que se
   * quer truncar é o passado, não o presente.
   *
   * `desde` é para quem só quer saber o que está em aberto agora (o Início): lê um bloco só.
   */
  listarMensagens: async (orgId: string, desde?: string): Promise<MensagemUnificada[]> => {
    const linhas = await buscarEmBlocos<LinhaDaView>(
      async (inicio, fim) => {
        const ler = () => {
          const base = supabase
            .from("mensagens_do_atendimento")
            .select(viewTemLeitura ? `${COLUNAS_DA_VIEW}, lida_em` : COLUNAS_DA_VIEW)
            .eq("org_id", orgId);
          return (desde ? base.gte("created_at", desde) : base).order("created_at", { ascending: false }).range(inicio, fim);
        };
        let { data, error } = await ler();
        // Tela nova com banco antigo: segue sem o "não lida", em vez de quebrar.
        if (viewTemLeitura && semColuna(error)) {
          viewTemLeitura = false;
          ({ data, error } = await ler());
        }
        return { data: (data ?? null) as unknown as LinhaDaView[] | null, error };
      },
      { teto: desde ? BLOCO : TETO_MENSAGENS },
    );

    return linhas
      .filter((l): l is LinhaDaView & { id: string; created_at: string } =>
        !!l.id && !!l.created_at && (l.canal === "whatsapp" || l.canal === "instagram"))
      .map((l): MensagemUnificada => {
        const entrada = l.direction === "inbound";
        return {
          id: l.id,
          canal: l.canal as CanalAtendimento,
          contact_id: l.contact_id,
          deal_id: l.deal_id,
          direction: entrada ? "inbound" : "outbound",
          identidade: (entrada ? l.de : l.para) ?? "",
          texto: l.body,
          assunto: null,
          message_type: l.message_type ?? "text",
          status: l.status ?? "",
          created_at: l.created_at,
          lido: !entrada || l.lida_em !== null,
          user_id: l.user_id,
        };
      })
      .reverse();
  },

  /**
   * E-mail, da tabela `emails`.
   *
   * Lixeira, spam e rascunho ficam FORA: são estados da caixa de e-mail, não
   * conversa em andamento. Quem precisa deles abre a caixa completa, que
   * continua existindo em `/inbox` com pastas, rótulos e anexos.
   *
   * Com `desde`, só o que está ligado a um contato: boletim não é gente esperando resposta.
   */
  listarEmails: async (orgId: string, userId: string | null, desde?: string): Promise<MensagemUnificada[]> => {
    const linhas = await buscarEmBlocos<LinhaDeEmail>(
      async (inicio, fim) => {
        const base = supabase
          .from("emails")
          .select(COLUNAS_DE_EMAIL)
          .eq("org_id", orgId);
        const { data, error } = await (desde ? base.gte("created_at", desde).not("contact_id", "is", null) : base)
          .order("created_at", { ascending: false })
          .range(inicio, fim);
        return { data: (data ?? null) as unknown as LinhaDeEmail[] | null, error };
      },
      { teto: TETO_EMAILS },
    );

    return linhas
      .filter((l) => !l.is_trashed && !l.is_spam && l.status !== "draft")
      .map((l): MensagemUnificada => {
        const entrada = l.direction === "inbound";
        const quando = l.sent_at ?? l.created_at;
        return {
          id: l.id,
          canal: "email" as const,
          contact_id: l.contact_id,
          deal_id: l.deal_id,
          direction: entrada ? "inbound" : "outbound",
          identidade: ((entrada ? l.from_email : l.to_emails?.[0]) ?? "").toLowerCase(),
          texto: null,
          assunto: l.subject,
          message_type: "text",
          status: l.status ?? "",
          created_at: quando ?? new Date(0).toISOString(),
          // "Não lida" é da caixa de QUEM recebeu. O colega acompanha a conversa com o
          // cliente, mas não tem o que marcar na caixa do outro.
          lido: !entrada || l.is_read !== false || (!!l.user_id && l.user_id !== userId),
          user_id: l.user_id,
          message_id: l.message_id,
        };
      })
      .filter((m) => !!m.identidade)
      .reverse();
  },

  /** O corpo dos e-mails que a tela vai mostrar, por id. */
  corposDeEmail: async (ids: string[]): Promise<Record<string, string>> => {
    const corpos: Record<string, string> = {};
    for (let i = 0; i < ids.length; i += LOTE_DE_CORPOS) {
      const { data, error } = await supabase
        .from("emails")
        .select("id, body_html")
        .in("id", ids.slice(i, i + LOTE_DE_CORPOS));
      if (error) throw error;
      for (const e of data ?? []) corpos[e.id] = e.body_html ?? "";
    }
    return corpos;
  },

  /**
   * Marca como lidas as mensagens recebidas de uma conversa.
   *
   * Pela função do banco, e não por UPDATE: as tabelas de mensagem não têm
   * política de escrita para o app. No banco sem `marcar_atendimento_lido` cai na
   * função antiga, que só conhece WhatsApp com contato.
   */
  marcarLida: async (canal: CanalAtendimento, contactId: string | null, identidade: string, idsDeEmail: string[]): Promise<void> => {
    if (canal === "email") {
      if (idsDeEmail.length === 0) return;
      const { error } = await supabase.from("emails").update({ is_read: true }).in("id", idsDeEmail);
      if (error) throw error;
      return;
    }
    const { error } = await supabase.rpc("marcar_atendimento_lido", { _canal: canal, _contact_id: contactId, _identidade: identidade });
    if (!error) return;
    if (error.code !== "PGRST202") throw error;
    if (canal !== "whatsapp" || !contactId) return;
    const antiga = await supabase.rpc("marcar_conversa_lida", { _contact_id: contactId });
    if (antiga.error) throw antiga.error;
  },

  /** Cadastra quem escreveu e liga a ele as mensagens que já existem. */
  cadastrarDaConversa: async (canal: CanalAtendimento, identidade: string, nome: string): Promise<string> => {
    const { data, error } = await supabase.rpc("cadastrar_da_conversa", { _canal: canal, _identidade: identidade, _nome: nome });
    if (error?.code === "PGRST202") throw new Error("O cadastro pela conversa depende de uma atualização do banco que ainda não foi aplicada.");
    if (error) throw error;
    return data;
  },

  /** Os modelos de WhatsApp da organização, como o provedor os devolveu. */
  listarModelos: async (orgId: string) => {
    const { data, error } = await supabase
      .from("whatsapp_templates")
      .select("name, language, status, components")
      .eq("org_id", orgId);
    if (error) throw error;
    return data ?? [];
  },

  /**
   * Os contatos citados pelas mensagens, em lotes.
   *
   * `.in()` vai na URL: mil ids de uma vez estouram o limite do servidor antes
   * de qualquer coisa responder.
   */
  listarContatos: async (ids: string[]): Promise<ContatoDoAtendimento[]> => {
    const unicos = Array.from(new Set(ids)).filter(Boolean);
    const contatos: ContatoDoAtendimento[] = [];

    for (let i = 0; i < unicos.length; i += LOTE_DE_IDS) {
      const { data, error } = await supabase
        .from("contacts")
        .select("id, first_name, last_name, email, phone, instagram_username, owner_id")
        .in("id", unicos.slice(i, i + LOTE_DE_IDS));
      if (error) throw error;
      for (const c of data ?? []) {
        contatos.push({
          id: c.id,
          nome: [c.first_name, c.last_name].filter(Boolean).join(" ").trim(),
          email: c.email,
          phone: c.phone,
          instagram_username: c.instagram_username,
          owner_id: c.owner_id,
        });
      }
    }
    return contatos;
  },

  /**
   * Quais canais existem, sem ler a configuração.
   *
   * `whatsapp_config` guarda `webhook_verify_token`, e enquanto a tela
   * consultava a tabela quem não era admin recebia vazio e lia "WhatsApp ainda
   * não está conectado", com link para uma página de administrador. Mentira, e
   * sem saída. A função devolve booleanos e mais nada.
   *
   * `whatsappLivre`: o número entrou por QR code, então não existe janela de 24 horas nem
   * modelo aprovado. Isso é regra da API oficial.
   */
  canaisConectados: async (orgId: string): Promise<{ whatsapp: boolean; instagram: boolean; whatsappLivre: boolean }> => {
    const { data, error } = await supabase.rpc("canais_do_atendimento", { _org_id: orgId });
    if (error) throw error;
    const linha = data?.[0];
    return { whatsapp: !!linha?.whatsapp, instagram: !!linha?.instagram, whatsappLivre: !!linha?.whatsapp_livre };
  },
};

export type PedidoDeEnvio = {
  canal: CanalAtendimento;
  texto: string;
  contactId: string | null;
  dealId: string | null;
  /** Telefone, IGSID ou endereço de e-mail do outro lado. */
  identidade: string;
  /** Só e-mail: o assunto da resposta, já com "Re:". */
  assunto?: string | null;
  /** Só e-mail: a mensagem do Gmail respondida, para a resposta não abrir outra conversa lá. */
  emResposta?: string | null;
  /** Só WhatsApp: modelo aprovado, no lugar do texto. */
  modelo?: { nome: string; idioma: string; valores: string[] };
  orgId: string;
  userId: string | null;
};

/**
 * O envio, pelas MESMAS rotas que já existiam.
 *
 * Nenhuma delas é nova: `whatsapp-send`, `instagram-send` e `gmail-send` são as
 * funções que as três telas antigas chamavam, com o mesmo corpo. Passam por
 * aqui para a tela unificada não ter três blocos de `invoke` competindo dentro
 * de um `if` -- e para o motivo do erro sair por `erroDaFuncao` nos três casos.
 *
 * `erroDaFuncao` e não `error.message`: o `invoke` NÃO lê o corpo em status
 * não-2xx, e "Edge Function returned a non-2xx status code" esconde o motivo
 * real -- que a função escreveu no corpo, e que quase sempre diz o que fazer.
 */
export async function enviarPeloCanal(pedido: PedidoDeEnvio): Promise<void> {
  const { canal, texto, contactId, dealId, identidade, assunto, emResposta, modelo, orgId, userId } = pedido;

  const res = canal === "instagram"
    ? await supabase.functions.invoke("instagram-send", {
      body: { contactId, text: texto, dealId },
    })
    : canal === "whatsapp"
      ? await supabase.functions.invoke("whatsapp-send", {
        body: modelo
          ? {
            to: identidade, contactId, dealId,
            template: {
              name: modelo.nome,
              language: modelo.idioma,
              components: modelo.valores.length
                ? [{ type: "body", parameters: modelo.valores.map((text) => ({ type: "text", text })) }]
                : [],
            },
          }
          : { to: identidade, text: texto, contactId, dealId },
      })
      : await supabase.functions.invoke("gmail-send", {
        body: {
          org_id: orgId,
          user_id: userId,
          contact_id: contactId,
          deal_id: dealId,
          to: [identidade],
          subject: assunto,
          // Marcação e não texto cru: `gmail-send` monta um corpo HTML, e a quebra de linha
          // e um "preço < 10 mil" sumiriam do e-mail.
          html: textoParaHtml(texto),
          reply_to_message_id: emResposta ?? null,
        },
      });

  const motivo = await erroDaFuncao(res);
  if (motivo) throw new Error(motivo);
}
