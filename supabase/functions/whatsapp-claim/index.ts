/**
 * Conecta um número da conta da Meta como o WhatsApp da empresa.
 *
 * A corrida é resolvida no banco, não aqui: os índices únicos garantem um número por
 * empresa e uma empresa por número, e `gravarNumeroDaEmpresa` traduz a recusa.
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

    const { phone_number_id } = await req.json().catch(() => ({}));
    if (typeof phone_number_id !== "string" || !phone_number_id.trim()) {
      return json({ ok: false, error: "Escolha um número." }, 400);
    }

    const credencial = await carregarCredencial(admin, quem.orgId);
    if (!credencial.ok) return json({ ok: false, error: explicarAusencia(credencial.motivo) }, 400);

    const prov = resolverProvedor(credencial.cred.provider);
    // No QR code o número não se escolhe, se pareia. E o servidor pode ser dividido entre
    // empresas: escolher da lista dele seria pegar o aparelho de outra.
    if (prov.formaDePareamento !== "lista") {
      return json({ ok: false, error: "Este WhatsApp conecta por QR code." }, 400);
    }

    // Confirmar na Meta que o número É da conta desta empresa. Sem isto, qualquer id
    // entraria na tabela, inclusive o de outra, e as mensagens dela viriam para cá.
    const numeros = await prov.listarNumeros(credencial.cred);
    const escolhido = numeros.find((n) => n.id === phone_number_id.trim());
    if (!escolhido) {
      return json({ ok: false, error: "Este número não pertence ao WhatsApp da empresa." }, 400);
    }

    const gravou = await gravarNumeroDaEmpresa(admin, {
      orgId: quem.orgId, userId: quem.userId, provider: prov.nome,
      numeroId: escolhido.id, instancia: null,
      telefone: escolhido.telefone, nome: escolhido.nomeVerificado,
    });
    if (!gravou.ok) return json({ ok: false, error: gravou.erro }, gravou.status);

    // Liga o app à conta. Sem isto o envio funciona e nenhuma mensagem chega.
    let avisoWebhook: string | null = null;
    try {
      await prov.apontarWebhook(credencial.cred, "", "");
    } catch (e) {
      avisoWebhook = e instanceof Error ? e.message : String(e);
      console.error("whatsapp-claim: app não inscrito na conta", avisoWebhook);
    }
    return json({ ok: true, conexao: gravou.conexao, avisoWebhook });
  } catch (e) {
    console.error("whatsapp-claim", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
