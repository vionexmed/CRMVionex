import { chamarFuncao } from "@/lib/api/funcoes";
import { mensagemErro } from "@/lib/erro-supabase";

/** O código do provedor vale uma vez, e o efeito da tela pode rodar duas. */
const usados = new Set<string>();

/**
 * Termina a conexão com o Google ou o Instagram.
 *
 * Quem volta do provedor traz só um código; é esta chamada, com o login, que o troca pela conexão.
 * O servidor confere que quem conclui é quem começou. Devolve os mesmos parâmetros que a tela já
 * sabia ler, ou `null` se este código já foi usado.
 */
export async function concluirAutorizacao(funcao: "gmail-oauth-callback" | "instagram-oauth-callback", params: URLSearchParams): Promise<URLSearchParams | null> {
  const code = params.get("autorizacao");
  const state = params.get("estado");
  if (!code || !state || usados.has(code)) return null;
  usados.add(code);
  try {
    return new URLSearchParams(await chamarFuncao<Record<string, string>>(funcao, { code, state }));
  } catch (e) {
    return new URLSearchParams({ gmail: "erro", instagram: "erro", detalhe: mensagemErro(e) });
  }
}
