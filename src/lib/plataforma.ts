export { PLATAFORMA } from "../../supabase/functions/_shared/plataforma";

/** Para onde vai o pedido de ajuda e o aviso de erro. */
export const EMAIL_DE_SUPORTE = "contato@iabrazil.com";

/**
 * O ID do cliente no Google Cloud, para o "Continuar com o Google". É público: vai no endereço que a pessoa
 * abre. Sem ele o botão não aparece. A chave secreta fica só no Supabase.
 */
export const CLIENTE_DO_GOOGLE: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
