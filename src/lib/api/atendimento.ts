import { supabase } from "@/integrations/supabase/client";
import { BLOCO, buscarEmBlocos } from "@/lib/paginar";
import { erroDaFuncao } from "@/lib/erro-supabase";

/**
 * A leitura e o envio do Atendimento: WhatsApp e Instagram num lugar só.
 *
 * A view `mensagens_do_atendimento` une os dois com uma coluna `canal`, e
 * `canais_do_atendimento` diz quais estão conectados sem abrir a credencial. E-mail não
 * entra: mora na Caixa de e-mail (`/inbox`), com pastas, assunto e anexos.
 *
 * TUDO PAGINADO. O PostgREST corta em 1000 linhas em silêncio, e a conversa mais recente
 * de um canal sumia por causa de conversa velha do outro.
 */

export type CanalAtendimento = "whatsapp" | "instagram";

/** O rótulo que vai para a tela. Nunca a cor sozinha — ver `Atendimento.tsx`. */
export const ROTULO_CANAL: Record<CanalAtendimento, string> = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
};

/**
 * Uma mensagem, qualquer que seja o canal.
 *
 * `identidade` é o outro lado da conversa já resolvido: telefone no WhatsApp e IGSID no
 * Instagram.
 */
export type MensagemUnificada = {
  id: string;
  canal: CanalAtendimento;
  contact_id: string | null;
  deal_id: string | null;
  direction: "inbound" | "outbound";
  identidade: string;
  texto: string | null;
  message_type: string;
  status: string;
  created_at: string;
  /** Mensagem recebida que alguém já abriu. Enviada é sempre lida. */
  lido: boolean;
  /** Quem da equipe escreveu. Nulo quando saiu por fora do CRM. */
  user_id: string | null;
  /** O módulo do atendente que escreveu, ou "sequencia". Ausente: uma pessoa. */
  automatica?: string | null;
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

const TETO_MENSAGENS = 2000;

/** Contato por lote: uma URL com mil ids não passa, e `.in()` vai na query. */
const LOTE_DE_IDS = 200;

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
  automatica?: string | null;
};

const COLUNAS_DA_VIEW =
  "id, user_id, canal, contact_id, deal_id, direction, de, para, body, message_type, status, created_at, lida_em";

/** `automatica` entrou na view em 20261223120000. Fica falso se o banco ainda não a tiver. */
let viewTemAutomatica = true;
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
            .select(viewTemAutomatica ? `${COLUNAS_DA_VIEW}, automatica` : COLUNAS_DA_VIEW)
            .eq("org_id", orgId);
          return (desde ? base.gte("created_at", desde) : base).order("created_at", { ascending: false }).range(inicio, fim);
        };
        let { data, error } = await ler();
        // Tela nova com banco antigo: segue sem dizer quem é automático, em vez de quebrar.
        if (viewTemAutomatica && semColuna(error)) {
          viewTemAutomatica = false;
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
          message_type: l.message_type ?? "text",
          status: l.status ?? "",
          created_at: l.created_at,
          lido: !entrada || l.lida_em !== null,
          user_id: l.user_id,
          automatica: l.automatica ?? null,
        };
      })
      .reverse();
  },

  /**
   * Marca como lidas as mensagens recebidas de uma conversa.
   *
   * Pela função do banco, e não por UPDATE: as tabelas de mensagem não têm
   * política de escrita para o app. No banco sem `marcar_atendimento_lido` cai na
   * função antiga, que só conhece WhatsApp com contato.
   */
  marcarLida: async (canal: CanalAtendimento, contactId: string | null, identidade: string): Promise<void> => {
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
  /** Telefone ou IGSID do outro lado. */
  identidade: string;
  /** Só WhatsApp: modelo aprovado, no lugar do texto. */
  modelo?: { nome: string; idioma: string; valores: string[] };
};

/**
 * O envio. `erroDaFuncao` e não `error.message`: o `invoke` não lê o corpo em status não-2xx,
 * e é no corpo que a função diz o motivo.
 */
export async function enviarPeloCanal(pedido: PedidoDeEnvio): Promise<void> {
  const { canal, texto, contactId, dealId, identidade, modelo } = pedido;

  const res = canal === "instagram"
    ? await supabase.functions.invoke("instagram-send", {
      body: { contactId, text: texto, dealId },
    })
    : await supabase.functions.invoke("whatsapp-send", {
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
      });

  const motivo = await erroDaFuncao(res);
  if (motivo) throw new Error(motivo);
}
