/**
 * Endereço que o cliente copia para o site ou o sistema dele.
 *
 * Passa pelo domínio do próprio CRM, que repassa à função (`rewrites` em vercel.json). Assim o
 * endereço do banco não aparece, e trocar de projeto no Supabase não quebra o formulário que já
 * está no site do cliente. Função nova aqui entra também na lista do vercel.json.
 */
export type FuncaoPublica = "lead-capture" | "public-api" | "tracking" | "whatsapp-webhook" | "instagram-webhook";

export const enderecoPublico = (funcao: FuncaoPublica) => `${window.location.origin}/api/${funcao}`;
