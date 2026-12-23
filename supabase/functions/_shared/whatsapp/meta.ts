/**
 * Provedor WhatsApp Cloud API (oficial da Meta).
 *
 * Concentra tudo o que sabe de Graph API: era código solto dentro de
 * whatsapp-send e whatsapp-webhook, cada um com a própria constante de versão.
 *
 * Sobre a hierarquia, que explica por que a credencial tem WABA e a rota tem
 * número: o token de sistema pertence ao WABA e envia por QUALQUER número dele.
 * Logo o token é da organização, e o que varia por pessoa é só a origem.
 */
import type {
  Credencial,
  EventoWebhook,
  NumeroDisponivel,
  ProvedorWhatsApp,
  ResultadoEnvio,
  Rota,
} from "./types.ts";

const GRAPH = "https://graph.facebook.com/v21.0";

/**
 * Só os campos que a gente realmente lê do webhook da Meta — não é o schema
 * completo dela. Tipar assim, em vez de `any`, é o que faz o compilador cobrar
 * a checagem de nulo em cada nível: o payload chega da internet e qualquer
 * campo pode faltar.
 */
type PayloadMeta = {
  entry?: {
    changes?: {
      value?: {
        metadata?: { phone_number_id?: string; display_phone_number?: string };
        contacts?: { profile?: { name?: string } }[];
        messages?: {
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
          button?: { text?: string };
          interactive?: {
            button_reply?: { title?: string };
            list_reply?: { title?: string };
          };
        }[];
        statuses?: {
          id?: string;
          status?: string;
          errors?: { message?: string }[];
        }[];
      };
    }[];
  }[];
};

/** A Meta devolve o motivo aninhado; sem isto o erro chega como "[object Object]". */
function mensagemDeErro(json: unknown): string {
  const e = (json as { error?: { message?: string; error_user_msg?: string } })?.error;
  return e?.error_user_msg || e?.message || JSON.stringify(json).slice(0, 500);
}

async function postMensagem(
  cred: Credencial,
  rota: Rota,
  payload: Record<string, unknown>,
): Promise<ResultadoEnvio> {
  // Authorization: Bearer, nunca token na query string. O meta-ads-sync põe o
  // token na URL e ele acaba nos logs — não repetir aqui.
  const resp = await fetch(`${GRAPH}/${rota.origem}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cred.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: rota.para,
      recipient_type: "individual",
      ...payload,
    }),
  });

  const json = await resp.json().catch(() => ({}));

  if (!resp.ok) {
    return { ok: false, idMensagem: null, bruto: json, erro: mensagemDeErro(json) };
  }

  return {
    ok: true,
    idMensagem: (json as { messages?: { id?: string }[] })?.messages?.[0]?.id ?? null,
    bruto: json,
    erro: null,
  };
}

/**
 * O pareamento da Meta é escolher um número que JÁ existe no WABA — quem
 * verifica o telefone é o Business Manager, fora do CRM. Não há QR code.
 *
 * `formaDePareamento: "lista"` é o que diz à tela para desenhar a lista em vez
 * do QR; os quatro métodos abaixo existem só para o contrato fechar, e recusam
 * dizendo o caminho certo em vez de "não implementado".
 */
const SO_QRCODE =
  "O WhatsApp oficial da Meta não parea por QR code. O número é cadastrado no "
  + "Business Manager e escolhido na lista.";

export const provedorMeta: ProvedorWhatsApp = {
  nome: "meta",
  formaDePareamento: "lista",

  iniciarPareamento: () => Promise.reject(new Error(SO_QRCODE)),
  consultarPareamento: () => Promise.reject(new Error(SO_QRCODE)),
  encerrarInstancia: () => Promise.reject(new Error(SO_QRCODE)),

  /**
   * A URL é cadastrada à mão no app da Meta e validada pelo `hub.challenge`. O que dá
   * para fazer por API, e costuma ser esquecido, é ligar o app à conta: sem isso a
   * URL está certa e mesmo assim não chega mensagem nenhuma.
   */
  async apontarWebhook(cred) {
    if (!cred.wabaId) return;
    const resp = await fetch(`${GRAPH}/${cred.wabaId}/subscribed_apps`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cred.token}` },
    });
    if (!resp.ok) throw new Error(mensagemDeErro(await resp.json().catch(() => ({}))));
  },

  enviarTexto(cred, rota, texto) {
    return postMensagem(cred, rota, { type: "text", text: { body: texto } });
  },

  /** Até 3 opções, botões; de 4 a 10, uma lista. A Meta recusa nome repetido e texto acima de 1024 letras. */
  enviarOpcoes(cred, rota, { texto, nomes, numerado }) {
    const emBotoes = nomes.length <= 3;
    const titulos = nomes.map((n) => n.trim().slice(0, emBotoes ? 20 : 24).trim());
    if (!texto || texto.length > 1024 || !nomes.length || nomes.length > 10 || new Set(titulos).size < titulos.length || titulos.includes("")) {
      return provedorMeta.enviarTexto(cred, rota, numerado);
    }
    return postMensagem(cred, rota, {
      type: "interactive",
      interactive: emBotoes
        ? { type: "button", body: { text: texto }, action: { buttons: titulos.map((title, i) => ({ type: "reply", reply: { id: String(i + 1), title } })) } }
        : { type: "list", body: { text: texto }, action: { button: "Ver opções", sections: [{ title: "Opções", rows: titulos.map((title, i) => ({ id: String(i + 1), title })) }] } },
    });
  },

  enviarArquivo(cred, rota, { tipo, url, legenda, nome }) {
    const comLegenda = legenda ? { link: url, caption: legenda.slice(0, 1024) } : { link: url };
    switch (tipo) {
      case "imagem": return postMensagem(cred, rota, { type: "image", image: comLegenda });
      case "video": return postMensagem(cred, rota, { type: "video", video: comLegenda });
      case "audio": return postMensagem(cred, rota, { type: "audio", audio: { link: url } });
      default: return postMensagem(cred, rota, { type: "document", document: { ...comLegenda, filename: nome || "arquivo" } });
    }
  },

  enviarTemplate(cred, rota, template) {
    return postMensagem(cred, rota, {
      type: "template",
      template: {
        name: template.name,
        language: { code: template.language || "pt_BR" },
        components: template.components || [],
      },
    });
  },

  async verificarCredencial(cred) {
    if (!cred.wabaId) return { ok: false, erro: "WABA não informado." };

    const resp = await fetch(
      `${GRAPH}/${cred.wabaId}?fields=id,name`,
      { headers: { Authorization: `Bearer ${cred.token}` } },
    );
    const json = await resp.json().catch(() => ({}));

    if (!resp.ok) return { ok: false, erro: mensagemDeErro(json) };
    return { ok: true, erro: null };
  },

  async listarNumeros(cred) {
    if (!cred.wabaId) throw new Error("WABA não informado.");

    const resp = await fetch(
      `${GRAPH}/${cred.wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating&limit=100`,
      { headers: { Authorization: `Bearer ${cred.token}` } },
    );
    const json = await resp.json().catch(() => ({}));

    if (!resp.ok) throw new Error(mensagemDeErro(json));

    const dados = (json as { data?: Record<string, string>[] })?.data ?? [];
    return dados.map((n): NumeroDisponivel => ({
      id: n.id,
      telefone: n.display_phone_number ?? null,
      nomeVerificado: n.verified_name ?? null,
      qualidade: n.quality_rating ?? null,
    }));
  },

  lerWebhook(payload) {
    const eventos: EventoWebhook[] = [];
    const corpo = payload as PayloadMeta;

    for (const entry of corpo?.entry || []) {
      for (const change of entry?.changes || []) {
        const value = change?.value;
        if (!value) continue;

        // O número que RECEBEU. É por ele que se descobre de quem é a conexão —
        // um webhook só serve a todos os números do WABA.
        const origem = value.metadata?.phone_number_id;
        if (!origem) continue;

        for (const msg of value.messages || []) {
          // Sem id não há como deduplicar (wa_message_id é UNIQUE) e sem
          // remetente não há conversa — descartar é melhor que gravar lixo.
          if (!msg.id || !msg.from) continue;

          // Mesma extração de texto de antes: tipo sem texto vira "[tipo]" em
          // vez de nulo, senão a conversa mostra bolha vazia.
          const tipo = msg.type ?? "unknown";
          let texto: string | null;
          if (tipo === "text") texto = msg.text?.body ?? null;
          else if (tipo === "button") texto = msg.button?.text ?? null;
          else if (tipo === "interactive") {
            texto = msg.interactive?.button_reply?.title
              ?? msg.interactive?.list_reply?.title
              ?? null;
          } else texto = `[${tipo}]`;

          eventos.push({
            tipo: "mensagem",
            origem,
            idMensagem: msg.id,
            nossa: false,
            de: msg.from,
            para: value.metadata?.display_phone_number ?? "",
            texto,
            tipoConteudo: tipo,
            nomePerfil: value.contacts?.[0]?.profile?.name ?? null,
            bruto: msg,
          });
        }

        for (const st of value.statuses || []) {
          if (!st.id || !st.status) continue;
          eventos.push({
            tipo: "status",
            origem,
            idMensagem: st.id,
            status: st.status,
            erro: st.errors?.[0]?.message ?? null,
          });
        }
      }
    }

    return eventos;
  },
};
