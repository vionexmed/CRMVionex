/**
 * Cadastra o WhatsApp da organização: a conta, o token e, na Meta, a chave do app.
 *
 * Feito uma vez, por quem administra. Cada empresa tem os próprios: antes o token era um
 * só, guardado no servidor, e servia a todas.
 *
 * Segue validate-slack-webhook: testa a credencial DE VERDADE antes de gravar,
 * para o erro aparecer aqui e não no primeiro envio.
 *
 * Token e chave vão para whatsapp_secrets — RLS habilitada e NENHUMA política, só
 * service_role alcança. E nunca voltam na resposta: quem já cadastrou não
 * consegue reler nem por esta função.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { carregarCredencial, quemChama, resolverProvedor } from "../_shared/whatsapp/index.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

/** Token de verificação do webhook. A Meta só ecoa de volta, não precisa ser secreto. */
function tokenDeVerificacao(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return json({ ok: false, error: "Não autenticado" }, 401);
    }

    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });

    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const quem = await quemChama(userClient, admin, "whatsapp");
    if (!quem.ok) return json({ ok: false, error: quem.erro }, quem.status);
    if (!quem.administra) {
      return json({ ok: false, error: "Só administradores configuram o WhatsApp da empresa" }, 403);
    }
    const { orgId } = quem;

    const corpo = await req.json().catch(() => ({}));
    const { waba_id, access_token, app_secret, provider, server_url, remover } = corpo as Record<string, unknown>;

    // ---------- Desligar ----------
    // Sai tudo de uma vez: número, conta e a configuração antiga. O histórico fica, porque
    // as linhas são desativadas e não apagadas.
    if (remover) {
      const credencial = await carregarCredencial(admin, orgId);
      if (credencial.ok && credencial.provider === "evolution") {
        const { data: pareadas } = await admin.from("whatsapp_connections")
          .select("instance_name").eq("org_id", orgId).eq("is_active", true);
        for (const { instance_name } of pareadas ?? []) {
          if (!instance_name) continue;
          // Servidor fora do ar não pode prender a empresa a ele.
          await resolverProvedor("evolution").encerrarInstancia(credencial.cred, instance_name as string)
            .catch((e: unknown) => console.error("whatsapp-waba-setup: instância não encerrada", e));
        }
      }
      await admin.from("whatsapp_connections").update({ is_active: false }).eq("org_id", orgId).eq("is_active", true);
      await admin.from("whatsapp_config").update({ is_active: false }).eq("org_id", orgId);
      await admin.from("whatsapp_secrets").delete().eq("org_id", orgId);
      await admin.from("whatsapp_business_accounts")
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq("org_id", orgId);
      return json({ ok: true, removido: true });
    }

    const prov = resolverProvedor(typeof provider === "string" ? provider : "meta");
    const daMeta = prov.nome === "meta";

    // Os dois provedores pedem coisas diferentes, e pedir a errada é o tipo de
    // erro que faz alguém procurar um "WABA ID" que não existe na Evolution.
    if (daMeta && (typeof waba_id !== "string" || !waba_id.trim())) {
      return json({ ok: false, error: "Informe o ID da conta WhatsApp Business (WABA)." }, 400);
    }
    if (!daMeta && (typeof server_url !== "string" || !server_url.trim())) {
      return json({ ok: false, error: "Informe a URL do servidor Evolution." }, 400);
    }
    if (typeof access_token !== "string" || !access_token.trim()) {
      return json({
        ok: false,
        error: daMeta ? "Informe o token de sistema." : "Informe a chave da API (apikey).",
      }, 400);
    }

    // Quem já tinha a chave guardada só troca o token. Sem chave nenhuma, a Meta manda as
    // mensagens e o CRM recusa todas, porque não tem como conferir a assinatura.
    const { data: guardado } = await admin
      .from("whatsapp_secrets").select("app_secret").eq("org_id", orgId).maybeSingle();
    const chaveDoApp = typeof app_secret === "string" && app_secret.trim()
      ? app_secret.trim()
      : (guardado?.app_secret as string | null) ?? null;
    if (daMeta && !chaveDoApp && !Deno.env.get("META_APP_SECRET")) {
      return json({ ok: false, error: "Informe a chave secreta do app. Sem ela as mensagens recebidas não entram no CRM." }, 400);
    }

    const cred = {
      provider: prov.nome,
      token: access_token.trim(),
      wabaId: daMeta ? (waba_id as string).trim() : null,
      serverUrl: daMeta ? null : (server_url as string).trim().replace(/\/+$/, ""),
    };

    // Validar ANTES de gravar. Credencial errada gravada é pior que recusada:
    // fica parecendo configurada e falha só quando alguém tenta enviar.
    const teste = await prov.verificarCredencial(cred);
    if (!teste.ok) {
      const quem = daMeta ? "A Meta" : "O servidor Evolution";
      return json({ ok: false, error: `${quem} recusou a credencial: ${teste.erro}` }, 400);
    }

    // Já traz os números, para o admin ver na hora que o cadastro pegou o WABA
    // certo — e para descobrir agora, não depois, que a conta está sem número.
    // Na Evolution não se lista: a instância é criada depois, ao ler o QR, e a lista
    // do servidor traria as de outras empresas.
    let numeros: Awaited<ReturnType<typeof prov.listarNumeros>> = [];
    if (daMeta) {
      try {
        numeros = await prov.listarNumeros(cred);
      } catch (e) {
        // Listagem que falha com credencial válida é quase sempre falta da permissão
        // whatsapp_business_management — vale recusar o cadastro e dizer isso, porque
        // sem ela não há número para escolher.
        return json({
          ok: false,
          error:
            "A credencial é válida, mas não consegui listar os números. " +
            "Confira se o token tem a permissão whatsapp_business_management. " +
            `Detalhe: ${e instanceof Error ? e.message : String(e)}`,
        }, 400);
      }
    }

    // Preserva o token de verificação já cadastrado: trocá-lo quebraria o
    // webhook que a Meta já validou, e a pessoa teria de reconfigurar lá.
    const { data: existente } = await admin
      .from("whatsapp_business_accounts")
      .select("id, webhook_verify_token")
      .eq("org_id", orgId)
      .maybeSingle();

    const verifyToken = existente?.webhook_verify_token || tokenDeVerificacao();

    const { data: conta, error: erroConta } = await admin
      .from("whatsapp_business_accounts")
      .upsert({
        org_id: orgId,
        provider: prov.nome,
        waba_id: cred.wabaId,
        server_url: cred.serverUrl,
        webhook_verify_token: verifyToken,
        is_active: true,
        updated_at: new Date().toISOString(),
      }, { onConflict: "org_id" })
      .select("id")
      .single();
    if (erroConta) throw erroConta;

    const { error: erroSegredo } = await admin
      .from("whatsapp_secrets")
      .upsert({
        org_id: orgId,
        access_token: cred.token,
        app_secret: daMeta ? chaveDoApp : null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "org_id" });
    if (erroSegredo) throw erroSegredo;

    return json({
      ok: true,
      provider: prov.nome,
      forma_de_pareamento: prov.formaDePareamento,
      waba_id: cred.wabaId,
      server_url: cred.serverUrl,
      // O admin precisa deste valor para colar no painel da Meta. Não é segredo:
      // a Meta só o ecoa de volta no handshake.
      webhook_verify_token: verifyToken,
      // `conta` diz ao webhook com a chave de QUAL empresa conferir a assinatura.
      webhook_url: `${url}/functions/v1/whatsapp-webhook?conta=${conta.id}`,
      // Só o que a tela precisa mostrar. O token NUNCA volta daqui.
      numeros: numeros.map((n) => ({
        id: n.id,
        telefone: n.telefone,
        nome: n.nomeVerificado,
        qualidade: n.qualidade,
      })),
    });
  } catch (e) {
    console.error("whatsapp-waba-setup", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
