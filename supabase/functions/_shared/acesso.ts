/**
 * O que o dono da plataforma bloqueou (página Plataforma). O navegador é barrado pelo banco; estas
 * funções usam a chave do servidor, que passa por cima dele, e por isso perguntam antes.
 */
export type Recurso = "whatsapp" | "instagram" | "email" | "ligacao" | "orcamento" | "api" | "ia";

const DESLIGADO: Record<Recurso, string> = {
  whatsapp: "O WhatsApp está desligado", instagram: "O Instagram está desligado", email: "O e-mail está desligado",
  ligacao: "As ligações estão desligadas", orcamento: "O orçamento por link está desligado", api: "A API está desligada", ia: "A IA está desligada",
};
export const SUSPENSA = "O acesso da sua empresa está suspenso. Fale com o suporte.";

// deno-lint-ignore no-explicit-any
type Banco = any;

/** `empresa`: bloqueada inteira. `recurso`: só ele. `null`: pode seguir. */
export async function travaDaEmpresa(admin: Banco, orgId: string, recurso?: Recurso): Promise<"empresa" | "recurso" | null> {
  const { data, error } = await admin.rpc("trava_da_empresa", { _org: orgId, _recurso: recurso ?? null });
  if (error) console.error("trava da empresa", error.message);
  return data ?? null;
}

/** A frase para mostrar a quem pediu, ou `null` quando pode seguir. */
export async function motivoDaTrava(admin: Banco, orgId: string, recurso: Recurso): Promise<string | null> {
  const trava = await travaDaEmpresa(admin, orgId, recurso);
  if (!trava) return null;
  return trava === "empresa" ? SUSPENSA : `${DESLIGADO[recurso]} para a sua empresa. Fale com o suporte.`;
}

/** De qual empresa é esta pessoa. Vazio também quando a empresa está bloqueada. */
export async function empresaDaPessoa(admin: Banco, userId: string): Promise<{ data: { org_id: string } | null }> {
  const { data, error } = await admin.rpc("get_user_org_id", { _user_id: userId });
  if (error) console.error("empresa da pessoa", error.message);
  return { data: data ? { org_id: data as string } : null };
}

/** As bloqueadas, para o que roda sozinho e passa por todas. */
export async function empresasBloqueadas(admin: Banco): Promise<Set<string>> {
  const { data } = await admin.from("empresa_acesso").select("org_id").eq("bloqueada", true);
  return new Set(((data ?? []) as { org_id: string }[]).map((x) => x.org_id));
}
