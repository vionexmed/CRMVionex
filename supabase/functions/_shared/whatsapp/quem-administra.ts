import { empresaDaPessoa, motivoDaTrava, type Recurso } from "../acesso.ts";
/**
 * Quem está chamando, e se pode mexer no WhatsApp da empresa.
 *
 * Conectar e desligar é de quem administra: o número é um só, e trocar por engano tira a
 * equipe inteira do ar. Responder por ele é de todo mundo.
 */
// deno-lint-ignore no-explicit-any
type Cliente = any;

export type Chamador =
  | { ok: true; userId: string; orgId: string; administra: boolean }
  | { ok: false; status: number; erro: string };

export async function quemChama(userClient: Cliente, admin: Cliente, recurso?: Recurso): Promise<Chamador> {
  const { data, error } = await userClient.auth.getUser();
  if (error || !data?.user) return { ok: false, status: 401, erro: "Não autenticado" };
  const userId = data.user.id as string;

  const { data: perfil } = await empresaDaPessoa(admin, userId);
  const orgId = perfil?.org_id as string | undefined;
  if (!orgId) return { ok: false, status: 403, erro: "Você não pertence a nenhuma organização" };
  const trava = recurso ? await motivoDaTrava(admin, orgId, recurso) : null;
  if (trava) return { ok: false, status: 403, erro: trava };

  const { data: papel } = await admin
    .from("user_roles").select("role").eq("user_id", userId).eq("org_id", orgId).maybeSingle();
  return { ok: true, userId, orgId, administra: papel?.role === "owner" || papel?.role === "admin" };
}

export const SO_QUEM_ADMINISTRA = "Só quem administra a empresa conecta ou troca o número do WhatsApp.";
