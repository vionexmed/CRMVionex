/**
 * Os números da conta da Meta da empresa, para quem administra escolher qual a equipe usa.
 *
 * Colar um phone_number_id à mão erra calado: só se descobre no primeiro envio.
 * O token NUNCA sai daqui. Quem fala com a Meta é esta função.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  carregarCredencial,
  explicarAusencia,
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

    const credencial = await carregarCredencial(admin, quem.orgId);
    if (!credencial.ok) {
      return json({ ok: false, motivo: credencial.motivo, error: explicarAusencia(credencial.motivo) }, 400);
    }

    const prov = resolverProvedor(credencial.cred.provider);
    // A lista da Evolution é a do SERVIDOR inteiro, que pode ser dividido entre empresas.
    if (prov.formaDePareamento !== "lista") {
      return json({ ok: false, error: "Este WhatsApp conecta por QR code." }, 400);
    }

    try {
      const numeros = await prov.listarNumeros(credencial.cred);
      return json({
        ok: true,
        numeros: numeros.map((n) => ({
          id: n.id, telefone: n.telefone, nome: n.nomeVerificado,
          // Verde, amarelo ou vermelho. Queda de qualidade vista cedo é ajustável; vista
          // tarde é bloqueio.
          qualidade: n.qualidade,
        })),
      });
    } catch (e) {
      // Erro 190 da Meta é token expirado ou revogado: a saída é recadastrar, não insistir.
      const msg = e instanceof Error ? e.message : String(e);
      return json({
        ok: false,
        motivo: "credencial_invalida",
        error: `A Meta recusou o token da empresa. Cadastre um novo. Detalhe: ${msg}`,
      }, 400);
    }
  } catch (e) {
    console.error("whatsapp-numbers", e);
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
