import { CLIENTE_DO_GOOGLE } from "@/lib/plataforma";

/**
 * Entrar com o Google sem passar pelo endereço do banco. O caminho pronto do Supabase manda a pessoa para
 * `<projeto>.supabase.co`, e é esse endereço que o Google mostra a ela. Aqui o Google devolve a prova de
 * quem é (`id_token`) direto ao CRM, em `/entrar`, e o Supabase só a confere.
 */
export const ROTA_DE_VOLTA = "/entrar";
const CHAVE = "vx-entrada-google";

const sorteio = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
async function resumo(texto: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** O endereço do Google. O sorteio fica nesta aba: a volta só vale para quem começou aqui, e uma vez só. */
export async function enderecoDoGoogle(origem = window.location.origin): Promise<string> {
  const estado = sorteio(), segredo = sorteio();
  sessionStorage.setItem(CHAVE, JSON.stringify({ estado, segredo }));
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: CLIENTE_DO_GOOGLE, redirect_uri: origem + ROTA_DE_VOLTA, response_type: "id_token", scope: "openid email profile",
    // O Google recebe só o resumo; o Supabase confere com o original.
    nonce: await resumo(segredo), state: estado,
    // Quem tem a conta pessoal e a do trabalho no mesmo navegador escolhe com qual entra.
    prompt: "select_account",
  })}`;
}

/** O que o Google devolveu. Resposta que não foi pedida nesta aba é recusada, venha de onde vier. */
export function lerVoltaDoGoogle(hash: string): { token: string; nonce: string } {
  let guardado: { estado?: string; segredo?: string } = {};
  try { guardado = JSON.parse(sessionStorage.getItem(CHAVE) ?? "{}"); } catch { /* Vazio: cai na recusa abaixo. */ }
  sessionStorage.removeItem(CHAVE);
  const p = new URLSearchParams(hash.replace(/^#/, "")), erro = p.get("error"), token = p.get("id_token");
  if (erro) throw new Error(erro);
  if (!token || !guardado.estado || !guardado.segredo || p.get("state") !== guardado.estado) throw new Error("A entrada com o Google não foi concluída. Tente de novo.");
  return { token, nonce: guardado.segredo };
}
