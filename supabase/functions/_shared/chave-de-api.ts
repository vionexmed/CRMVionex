import { travaDaEmpresa } from "./acesso.ts";
/**
 * Chaves de acesso criadas em Configurações › API.
 *
 * `formulario` só cadastra lead: ela fica à vista no código do site. `sistema` lê e grava pela
 * API e nunca vai para uma página. Uma não serve no lugar da outra.
 */

export type Escopo = "formulario" | "sistema";

// O cliente sem tipos gerados infere `never` nas linhas, por isso o `any`.
// deno-lint-ignore no-explicit-any
export async function empresaDaChave(sb: any, chave: string, escopo: Escopo): Promise<{ orgId: string; keyId: string } | { erro: string }> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave.trim())));
  const resumo = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  const { data } = await sb.from("api_keys").select("id, org_id, request_count, escopo")
    .eq("key_hash", resumo).eq("is_active", true).maybeSingle();
  if (!data) return { erro: "Chave de acesso inválida ou desativada." };
  if (data.escopo !== escopo) {
    return {
      erro: escopo === "sistema"
        ? "Esta chave é de formulário e só cadastra leads. Gere uma chave de sistema em Configurações, API e webhooks."
        : "Esta chave é de sistema e não pode ficar num site. Gere uma chave de formulário em Configurações, API e webhooks.",
    };
  }
  const trava = await travaDaEmpresa(sb, data.org_id, "api");
  // O formulário do site da empresa suspensa continua guardando os leads: ela acha todos ao voltar.
  if (trava && !(trava === "empresa" && escopo === "formulario")) return { erro: "O acesso pela API está desligado para esta empresa. Fale com o suporte." };
  await sb.from("api_keys").update({ last_used_at: new Date().toISOString(), request_count: (data.request_count ?? 0) + 1 }).eq("id", data.id);
  return { orgId: data.org_id as string, keyId: data.id as string };
}
