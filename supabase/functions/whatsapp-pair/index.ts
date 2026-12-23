/**
 * Pareamento do WhatsApp da empresa por QR code.
 *
 * É o equivalente da dupla whatsapp-numbers + whatsapp-claim para provedores em
 * que o número não existe antes: na Meta você ESCOLHE um número do WABA, aqui
 * você CRIA uma instância e parea o aparelho da empresa. Um só, para toda a equipe.
 *
 * Duas ações, ambas por POST:
 *   { acao: "iniciar" }   cria a instância, aponta o webhook, devolve o QR
 *   { acao: "consultar" } devolve o estado; ao conectar, grava a conexão
 *
 * O nome da instância é DETERMINÍSTICO por empresa. Sem isso, fechar a tela e
 * voltar criaria uma segunda instância, o aparelho ficaria pareado à primeira e
 * o QR novo nunca conectaria — com a tela dizendo "aguardando" para sempre.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  carregarCredencial,
  explicarAusencia,
  gravarNumeroDaEmpresa,
  quemChama,
  resolverProvedor,
  SO_QUEM_ADMINISTRA,
} from "../_shared/whatsapp/index.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

/**
 * `vionex-{org}-empresa`, com os doze primeiros hexadígitos da organização.
 *
 * Curto porque aparece na tela de aparelhos conectados do WhatsApp, e com a organização
 * porque o servidor Evolution pode atender mais de uma. Só [a-z0-9-]: a Evolution usa o
 * nome em rota de URL.
 */
function nomeDaInstancia(orgId: string): string {
  return `vionex-${orgId.replace(/[^a-f0-9]/gi, "").slice(0, 12).toLowerCase()}-empresa`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ ok: false, error: "Não autenticado" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const quem = await quemChama(userClient, admin, "whatsapp");
    if (!quem.ok) return json({ ok: false, error: quem.erro }, quem.status);
    if (!quem.administra) return json({ ok: false, error: SO_QUEM_ADMINISTRA }, 403);
    const { orgId, userId } = quem;

    const credencial = await carregarCredencial(admin, orgId);
    if (!credencial.ok) return json({ ok: false, error: explicarAusencia(credencial.motivo) }, 400);

    const prov = resolverProvedor(credencial.cred.provider);
    if (prov.formaDePareamento !== "qrcode") {
      return json({
        ok: false,
        error: "O WhatsApp desta empresa é o oficial da Meta. Escolha um número na lista.",
      }, 400);
    }

    const { acao } = await req.json().catch(() => ({}));

    // Quem já tinha um número pareado antes de ele virar da empresa segue com a instância
    // de lá: um nome novo pediria outra leitura do código sem motivo.
    const { data: atual } = await admin
      .from("whatsapp_connections").select("instance_name")
      .eq("org_id", orgId).eq("scope_type", "org").eq("is_active", true).maybeSingle();
    const instancia = (atual?.instance_name as string | null) ?? nomeDaInstancia(orgId);

    // ---------- iniciar ----------
    if (acao === "iniciar") {
      const pareamento = await prov.iniciarPareamento(credencial.cred, instancia);

      // O webhook é apontado DEPOIS de a instância existir, e a falha aqui não
      // derruba o pareamento: sem webhook o envio funciona e só o recebimento
      // fica mudo. Melhor conectar e avisar do que recusar tudo.
      let avisoWebhook: string | null = null;
      try {
        await prov.apontarWebhook(
          credencial.cred,
          instancia,
          `${url}/functions/v1/whatsapp-webhook?token=${encodeURIComponent(credencial.verifyToken)}`,
        );
      } catch (e) {
        avisoWebhook = e instanceof Error ? e.message : String(e);
        console.error("whatsapp-pair: webhook não configurado", avisoWebhook);
      }

      return json({ ok: true, pareamento, avisoWebhook });
    }

    // ---------- consultar ----------
    if (acao === "consultar") {
      const pareamento = await prov.consultarPareamento(credencial.cred, instancia);
      if (pareamento.estado !== "conectado") return json({ ok: true, pareamento });

      const gravou = await gravarNumeroDaEmpresa(admin, {
        orgId, userId, provider: prov.nome,
        // A coluna do número é obrigatória e única: na Evolution quem identifica é a instância.
        numeroId: instancia, instancia,
        telefone: pareamento.telefone, nome: pareamento.nomePerfil,
      });
      if (!gravou.ok) return json({ ok: false, error: gravou.erro }, gravou.status);
      return json({ ok: true, pareamento, conexao: gravou.conexao });
    }

    return json({ ok: false, error: 'Ação inválida. Use "iniciar" ou "consultar".' }, 400);
  } catch (e) {
    console.error("whatsapp-pair", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
