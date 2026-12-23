/**
 * Webhook de WhatsApp — Meta e Evolution.
 *
 * O parse saiu daqui e foi para `prov.lerWebhook()`: esta função virou o que
 * decide DE QUEM é a mensagem e o que fazer com ela. Antes o formato da Meta
 * estava inline, o que tornava impossível um segundo provedor.
 *
 * AS DUAS AUTENTICAÇÕES SÃO DIFERENTES, E ISSO NÃO DÁ PARA ABSTRAIR
 *
 * Meta      handshake GET com `hub.challenge`, e cada POST assinado em
 *           HMAC-SHA256 no cabeçalho `x-hub-signature-256`. Cada empresa tem o
 *           próprio app: `?conta=` diz com o segredo de QUAL conferir, e o que
 *           chegar só pode entrar nela. Sem `?conta=` vale o app do ambiente.
 * Evolution não assina nada. A autenticação é o `?token=` na URL do webhook,
 *           que é o `webhook_verify_token` da organização — a mesma coluna que
 *           a Meta usa no handshake, no mesmo papel de segredo compartilhado.
 *
 * As duas FALHAM FECHADAS. Sem segredo não há como distinguir o provedor de um
 * impostor, e um webhook aberto deixa qualquer pessoa na internet injetar
 * mensagem falsa no CRM — criando contato, conversa e histórico.
 *
 * O `?token=` NÃO é atalho para pular a assinatura da Meta: a conta encontrada
 * pelo token precisa ser de provedor `evolution`. Sem essa checagem, quem
 * descobrisse o token de uma conta Meta contornaria o HMAC.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { atender } from "../_shared/atendente/atender.ts";
import { depois } from "../_shared/telefonia/processar.ts";
import { resolverProvedor } from "../_shared/whatsapp/index.ts";

type Admin = ReturnType<typeof createClient>;

/** De quem é a mensagem que chegou. */
type Destino = {
  orgId: string;
  userId: string | null;
  conexaoId: string | null;
  /** Número que recebeu, para gravar em `to_number`. */
  de: string;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const url = new URL(req.url);

  // ---------- GET: handshake, só da Meta ----------
  if (req.method === "GET") {
    const modo = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const desafio = url.searchParams.get("hub.challenge");
    if (modo !== "subscribe" || !token) return new Response("Bad request", { status: 400 });

    // Nas duas tabelas: a nova, e a antiga que ainda atende quem não migrou.
    const { data: conta } = await admin
      .from("whatsapp_business_accounts").select("id").eq("webhook_verify_token", token).maybeSingle();
    const { data: cfg } = conta ? { data: null } : await admin
      .from("whatsapp_config").select("id").eq("webhook_verify_token", token).maybeSingle();

    if (!conta && !cfg) return new Response("Forbidden", { status: 403 });
    return new Response(desafio ?? "", { status: 200 });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const corpoCru = await req.text();
    const token = url.searchParams.get("token");

    let provider = "meta";
    /** A empresa provada pela URL. Preenchida, nada deste POST entra em outra. */
    let orgDoToken: string | null = null;

    if (token) {
      // ---------- Evolution: o token na URL é a credencial ----------
      const { data: conta } = await admin
        .from("whatsapp_business_accounts")
        .select("org_id, provider")
        .eq("webhook_verify_token", token)
        .maybeSingle();

      if (!conta) return new Response("Forbidden", { status: 403 });

      // A checagem que fecha o desvio do HMAC.
      if ((conta.provider as string) !== "evolution") {
        console.error("whatsapp-webhook: token usado por conta que não é Evolution");
        return new Response("Forbidden", { status: 403 });
      }

      provider = "evolution";
      orgDoToken = conta.org_id as string;
    } else {
      // ---------- Meta: assinatura HMAC ----------
      const contaNaUrl = url.searchParams.get("conta");
      let segredo = Deno.env.get("META_APP_SECRET");
      if (contaNaUrl) {
        const { data: conta } = await admin
          .from("whatsapp_business_accounts").select("org_id").eq("id", contaNaUrl).maybeSingle();
        if (!conta) return new Response("Forbidden", { status: 403 });
        orgDoToken = conta.org_id as string;
        const { data: doApp } = await admin
          .from("whatsapp_secrets").select("app_secret").eq("org_id", orgDoToken).maybeSingle();
        segredo = (doApp?.app_secret as string | null) ?? segredo;
      }
      if (!segredo) {
        console.error("META_APP_SECRET ausente — webhook recusado");
        return new Response(
          JSON.stringify({ error: "Webhook não configurado: META_APP_SECRET ausente" }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        );
      }
      if (!(await assinaturaConfere(segredo, req.headers.get("x-hub-signature-256") ?? "", corpoCru))) {
        return new Response("Forbidden", { status: 403 });
      }
    }

    const prov = resolverProvedor(provider);
    const eventos = prov.lerWebhook(JSON.parse(corpoCru));

    for (const ev of eventos) {
      const destino = await resolverDestino(admin, ev.origem, provider, orgDoToken);
      // Número que o CRM não conhece. Descartar em silêncio é o certo: o webhook da
      // Meta é do WABA inteiro e pode trazer número que ninguém conectou.
      if (!destino) continue;

      if (ev.tipo === "status") {
        // Pela empresa E pelo id: quando duas empresas do CRM conversam, a mesma
        // mensagem existe nas duas, com o mesmo id do WhatsApp.
        let marca = admin.from("whatsapp_messages")
          .update({ status: ev.status, error_message: ev.erro })
          .eq("org_id", destino.orgId).eq("direction", "outbound").eq("wa_message_id", ev.idMensagem);
        // Os avisos chegam fora de ordem, e "enviada" depois de "lida" voltava atrás.
        const jaPassou = JA_PASSOU[ev.status];
        if (jaPassou) marca = marca.not("status", "in", `(${jaPassou})`);
        const { error } = await marca;
        if (error) console.error("whatsapp-webhook: status não gravado", error.message);
        continue;
      }

      const outro = ev.nossa ? ev.para : ev.de;
      const { data: contactId, error: erroDoContato } = await admin.rpc("contato_do_whatsapp", {
        _org_id: destino.orgId,
        _telefone: outro,
        // Quem escreve para a empresa está se apresentando, e vira contato. Um número para
        // o qual a equipe escreveu do celular, não: só procura.
        _nome: ev.nossa ? null : ev.nomePerfil ?? "",
      });
      // Sem contato a mensagem entra do mesmo jeito: perder o cadastro é ruim, perder a
      // mensagem do cliente é pior.
      if (erroDoContato) console.error("whatsapp-webhook: contato não resolvido", erroDoContato.message);

      const { data: gravada, error } = await admin.from("whatsapp_messages").upsert({
        org_id: destino.orgId,
        user_id: destino.userId,
        connection_id: destino.conexaoId,
        contact_id: contactId ?? null,
        direction: ev.nossa ? "outbound" : "inbound",
        wa_message_id: ev.idMensagem,
        from_number: ev.nossa ? destino.de : ev.de,
        to_number: ev.nossa ? ev.para : ev.para || destino.de,
        body: ev.texto,
        message_type: ev.tipoConteudo,
        status: ev.nossa ? "sent" : "delivered",
        raw: ev.bruto,
      }, {
        onConflict: "org_id,wa_message_id",
        // O que saiu pelo CRM volta por aqui, e a linha de lá sabe quem escreveu.
        ignoreDuplicates: ev.nossa,
      }).select("id").maybeSingle();
      if (error) console.error("whatsapp-webhook: mensagem não gravada", error.message);
      // Depois de responder ao provedor: ele repete o aviso de quem demora.
      else if (!ev.nossa && gravada && !SEM_ATENDENTE.test(ev.tipoConteudo)) {
        void depois(atender(admin, { orgId: destino.orgId, mensagemId: gravada.id as string, telefone: ev.de, contactId: (contactId as string | null) ?? null }));
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("whatsapp-webhook error", e);
    // 200 mesmo em erro: a Meta desativa webhook que responde erro seguidas
    // vezes, e aí para de chegar TUDO — inclusive o que funcionava.
    return new Response(JSON.stringify({ ok: false }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

/** Reação e figurinha não pedem resposta. */
const SEM_ATENDENTE = /reaction|sticker|protocol|system|unsupported/i;

/** Estados adiante de cada um: quem já chegou lá não volta. */
const JA_PASSOU: Record<string, string> = { sent: "delivered,read", delivered: "read" };

/** HMAC-SHA256 do corpo cru, comparado em tempo constante. */
async function assinaturaConfere(segredo: string, assinatura: string, corpo: string): Promise<boolean> {
  const chave = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(segredo),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(corpo));
  const esperado = "sha256=" +
    Array.from(new Uint8Array(mac)).map((b) => b.toString(16).padStart(2, "0")).join("");

  if (assinatura.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < assinatura.length; i++) diff |= assinatura.charCodeAt(i) ^ esperado.charCodeAt(i);
  return diff === 0;
}

/**
 * `origem` é o phone_number_id na Meta e o nome da instância na Evolution — o
 * mesmo papel nos dois: dizer qual conexão recebeu.
 */
async function resolverDestino(
  admin: Admin,
  origem: string,
  provider: string,
  orgDoToken: string | null,
): Promise<Destino | null> {
  const coluna = provider === "evolution" ? "instance_name" : "phone_number_id";

  const { data: conexao } = await admin
    .from("whatsapp_connections")
    .select("id, org_id, user_id, display_phone_number")
    .eq(coluna, origem)
    .eq("is_active", true)
    .maybeSingle();

  if (conexao) {
    // Instância de outra organização respondendo com o token desta seria
    // mensagem entrando na empresa errada.
    if (orgDoToken && conexao.org_id !== orgDoToken) return null;
    return {
      orgId: conexao.org_id as string,
      userId: conexao.user_id as string | null,
      conexaoId: conexao.id as string,
      de: (conexao.display_phone_number as string | null) ?? "",
    };
  }

  // LEGADO: número da organização em whatsapp_config. Só Meta, e some junto com
  // o caminho legado de whatsapp-send.
  if (provider === "meta") {
    const { data: cfg } = await admin
      .from("whatsapp_config")
      .select("org_id, display_phone_number")
      .eq("phone_number_id", origem)
      .maybeSingle();
    if (cfg) {
      // A mesma trava de cima: sem ela, o app de uma empresa assinava mensagem para o
      // número antigo de outra.
      if (orgDoToken && cfg.org_id !== orgDoToken) return null;
      return {
        orgId: cfg.org_id as string,
        userId: null,
        conexaoId: null,
        de: (cfg.display_phone_number as string | null) ?? "",
      };
    }
  }

  return null;
}
