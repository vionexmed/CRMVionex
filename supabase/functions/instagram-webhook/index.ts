/**
 * Webhook de Instagram Direct.
 *
 * Mesma forma do `whatsapp-webhook`, e as diferenças estão todas em
 * `_shared/instagram/api.ts`. O que fica aqui é a decisão: de quem é a mensagem,
 * e o que fazer com ela.
 *
 * FALHA FECHADA, e é a razão de o handshake e o POST checarem coisas diferentes:
 *
 * GET   `hub.verify_token` conferido contra `instagram_connections`. É o aperto
 *       de mão que a Meta faz UMA vez, ao salvar a URL no painel.
 * POST  assinatura HMAC-SHA256 no cabeçalho `x-hub-signature-256`, com o segredo
 *       do app. Em TODA requisição.
 *
 * Um webhook aberto deixa qualquer pessoa na internet injetar mensagem falsa no
 * CRM -- criando contato, conversa e histórico. Não há aqui o atalho `?token=`
 * que o WhatsApp tem para a Evolution: lá ele existe porque a Evolution não
 * assina nada, e o Instagram sempre assina.
 *
 * O segredo do app do Instagram é PRÓPRIO, sem cair para `META_APP_SECRET`. Na
 * rota "Instagram Login" ele pode ser outro, e um fallback silencioso aqui
 * significaria assinatura conferida contra o segredo errado -- sempre falhando,
 * ou pior, conferida contra um segredo que vazou de outro contexto.
 *
 * De onde ele vem: `resolverCredencialApp`, na ordem CRM -> ambiente, igual ao
 * início e ao retorno do OAuth. Ler `Deno.env` direto aqui faria a credencial
 * cadastrada pela tela ser ignorada, e o sintoma seria o pior possível --
 * conectar funciona, enviar funciona, e nada entra.
 */
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { lerWebhook } from "../_shared/instagram/api.ts";
import { atenderComentario, atenderDirect } from "../_shared/instagram/atender.ts";
import { acharOuCriarContato, contaDoInstagram } from "../_shared/instagram/contato.ts";
import { resolverCredencialApp } from "../_shared/instagram/credencial.ts";
import { depois } from "../_shared/telefonia/processar.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const url = new URL(req.url);

  // ---------- GET: handshake ----------
  if (req.method === "GET") {
    const modo = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const desafio = url.searchParams.get("hub.challenge");
    if (modo !== "subscribe" || !token) return new Response("Bad request", { status: 400 });

    const { data: conexao } = await admin
      .from("instagram_connections")
      .select("id")
      .eq("webhook_verify_token", token)
      .maybeSingle();

    if (!conexao) return new Response("Forbidden", { status: 403 });
    return new Response(desafio ?? "", { status: 200 });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const corpoCru = await req.text();

    /*
     * PARSE ANTES DE CONFERIR A ASSINATURA, e é seguro -- mas exige explicação,
     * porque à primeira vista parece o contrário.
     *
     * Desde que a credencial passou a poder ser cadastrada POR ORGANIZAÇÃO
     * (`instagram_app_secrets`), o segredo que assina este POST depende de QUAL
     * conta recebeu a mensagem. E quem diz isso é o próprio corpo, em
     * `entry[].id`. Não há como escapar: para escolher o segredo é preciso ler o
     * envelope.
     *
     * O que torna isso seguro é o que NÃO se faz com esse valor: ele serve
     * exclusivamente para escolher qual segredo conferir. Nada é gravado, nada é
     * confiado, e se a assinatura falhar a requisição morre em 403 -- inclusive
     * quando o `entry.id` era de uma conta real. Um atacante que conheça o
     * ig_user_id consegue, no máximo, fazer o servidor ler uma linha do banco.
     *
     * O parse ficou em try/catch próprio porque corpo malformado tem de virar
     * 400, e não estourar no catch geral que responde 200.
     */
    let payload: unknown;
    try {
      payload = JSON.parse(corpoCru);
    } catch {
      return new Response("Bad request", { status: 400 });
    }

    const eventos = lerWebhook(payload);
    const contaQueRecebeu = eventos
      .map((e) => (e.tipo === "ignorado" ? null : e.conta))
      .find((c): c is string => !!c) ?? null;

    /*
     * A organização vem da CONEXÃO, não do corpo: o corpo diz qual conta, e é o
     * banco que diz de quem ela é. Sem conexão conhecida não há segredo por
     * organização, e sobra o do ambiente -- que é o caso de quem ainda não
     * cadastrou pela tela, e o do primeiro handshake de uma conta nova.
     */
    let orgDaConta: string | null = null;
    if (contaQueRecebeu) {
      const { data } = await admin
        .from("instagram_connections")
        .select("org_id")
        .eq("ig_user_id", contaQueRecebeu)
        .eq("is_active", true)
        .maybeSingle();
      orgDaConta = (data?.org_id as string | undefined) ?? null;
    }

    const cred = await resolverCredencialApp(admin, orgDaConta);
    if (!cred.appSecret) {
      console.error("instagram-webhook: nenhuma credencial de app (org=%s)", orgDaConta);
      return new Response(
        JSON.stringify({ error: "Webhook não configurado: nenhuma credencial de app de Instagram" }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }

    if (!(await assinaturaConfere(cred.appSecret, req.headers.get("x-hub-signature-256") ?? "", corpoCru))) {
      return new Response("Forbidden", { status: 403 });
    }

    for (const ev of eventos) {
      if (ev.tipo === "ignorado") {
        console.log("instagram-webhook ignorado: %s", ev.motivo);
        continue;
      }

      const destino = await contaDoInstagram(admin, { igUserId: ev.conta });
      // Conta que o CRM não conhece. Descartar em silêncio é o certo: o app pode
      // estar assinado em conta que ninguém conectou aqui.
      if (!destino) continue;
      // A assinatura provou UMA empresa, a da primeira conta do envelope. Com app próprio, as
      // contas seguintes só valem se forem dela: senão bastava pôr a própria conta na frente
      // para escrever na conversa de outra.
      if (cred.origem === "crm" && destino.orgId !== orgDaConta) continue;

      if (ev.tipo === "lido") {
        // "Lido" é da PESSOA lendo o que a empresa mandou. Marca o que saiu.
        await admin
          .from("instagram_messages")
          .update({ status: "read" })
          .eq("connection_id", destino.conexaoId)
          .eq("to_igsid", ev.pessoa)
          .eq("direction", "outbound")
          .neq("status", "read");
        continue;
      }

      // Quem só comentou não vira contato, a não ser que um fluxo responda.
      if (ev.tipo === "comentario") {
        void depois(atenderComentario(admin, destino, ev));
        continue;
      }

      const contactId = await acharOuCriarContato(admin, destino, ev.pessoa);

      /*
       * `de` e `para` dependem da direção, e trocá-los é o defeito que faz a
       * conversa aparecer espelhada: no eco (alguém respondeu pelo aplicativo do
       * celular) quem envia é a EMPRESA.
       */
      const de = ev.direcao === "inbound" ? ev.pessoa : destino.igUserId;
      const para = ev.direcao === "inbound" ? destino.igUserId : ev.pessoa;

      /*
       * `onConflict` pela empresa e pelo `mid` é o que torna a reentrega inofensiva. A Meta
       * reentrega quando não recebe 200, e sem isto cada reentrega duplicaria a
       * mensagem na tela, e o fluxo responderia de novo.
       *
       * Também é o que faz o eco da mensagem que o CRM acabou de enviar
       * reencontrar a própria linha em vez de criar uma segunda: quem envia
       * grava o `mid` que a Meta devolveu, e o eco traz o mesmo `mid`. A linha que já
       * existe fica como está: ela sabe quem escreveu, e o eco de um botão volta sem texto.
       */
      const { data: gravada, error } = await admin.from("instagram_messages").upsert({
        org_id: destino.orgId,
        connection_id: destino.conexaoId,
        contact_id: contactId,
        direction: ev.direcao,
        ig_message_id: ev.idMensagem,
        from_igsid: de,
        to_igsid: para,
        body: ev.texto,
        message_type: ev.tipoConteudo,
        status: ev.direcao === "inbound" ? "delivered" : "sent",
        raw: ev.bruto,
      }, { onConflict: "org_id,ig_message_id", ignoreDuplicates: true }).select("id").maybeSingle();
      if (error) console.error("instagram-webhook: mensagem não gravada", error.message);
      // Depois de responder à Meta: ela repete o aviso de quem demora.
      else if (gravada && ev.direcao === "inbound" && ev.tipoConteudo !== "unsupported") {
        void depois(atenderDirect(admin, destino, { igsid: ev.pessoa, contactId, mensagemId: gravada.id as string, mid: ev.idMensagem, toque: ev.toque }));
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("instagram-webhook error", e);
    // 200 mesmo em erro: a Meta desativa webhook que responde erro seguidas
    // vezes, e aí para de chegar TUDO — inclusive o que funcionava.
    return new Response(JSON.stringify({ ok: false }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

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
