import { mensagemErro } from "@/lib/erro-supabase";

/**
 * Erros do Supabase Auth em português, com o que fazer a seguir.
 *
 * A tela de entrada mostrava `error.message` cru: "Invalid login credentials"
 * em inglês, na primeira tela do produto. Pior que o idioma é a falta de
 * direção -- "credenciais inválidas" não diz se o problema é o e-mail, a senha
 * ou uma confirmação pendente, e cada um pede uma ação diferente.
 *
 * Casa por TRECHO da mensagem e não por código: o `code` do Auth só existe nas
 * versões novas do servidor, e a mensagem é o que todas devolvem.
 */
const TRECHOS: [RegExp, string][] = [
  [/invalid login credentials/i, "E-mail ou senha incorretos. Confira os dois ou recupere a senha."],
  [/email not confirmed/i, "Este e-mail ainda não foi confirmado. Abra o link que enviamos no cadastro."],
  [/user already registered|already been registered/i, "Já existe uma conta com este e-mail. Entre ou recupere a senha."],
  [/password should be at least (\d+)/i, "A senha precisa ter pelo menos $1 caracteres."],
  [/new password should be different/i, "A nova senha precisa ser diferente da atual."],
  [/for security purposes.*after (\d+) seconds?/i, "Aguarde $1 segundos antes de pedir outro e-mail."],
  [/email rate limit exceeded|rate limit/i, "Muitas tentativas seguidas. Aguarde um minuto e tente de novo."],
  [/unable to validate email address|invalid email/i, "Este e-mail não parece válido. Confira o endereço."],
  [/signups not allowed for otp/i, "Não há conta com este e-mail. Confira o endereço ou crie a sua."],
  [/signups not allowed|signup is disabled/i, "O cadastro aberto está desativado. Peça um convite a quem administra o CRM."],
  [/auth session missing|session.*expired|token.*expired|otp.*expired|link.*(invalid|expired)/i, "O link expirou ou já foi usado. Peça um novo."],
  // Entrar com o Google ou a Microsoft.
  [/access_denied|user denied|consent_required|cancel/i, "A entrada foi cancelada. Tente de novo ou use o e-mail e a senha."],
  [/nonce|id_token|unacceptable audience|bad id/i, "A entrada com o Google não foi concluída. Tente de novo."],
  [/getting user email|no email|email.*not.*verified/i, "Essa conta não informou um e-mail confirmado. Entre com o e-mail e a senha."],
  [/provider is not enabled|unsupported provider|exchange external code|external provider/i, "Esta forma de entrar não está disponível agora. Use o e-mail e a senha."],
  [/failed to fetch|network/i, "Sem conexão com o servidor. Verifique a internet e tente de novo."],
];

export function mensagemErroAuth(e: unknown): string {
  const original = mensagemErro(e);
  for (const [padrao, frase] of TRECHOS) {
    const m = original.match(padrao);
    if (m) return frase.replace("$1", m[1] ?? "");
  }
  return original;
}

/**
 * Link de acesso vencido: o Supabase devolve a pessoa à página com o motivo no
 * endereço (`#error_description=…` ou `?error_description=…`), e sem ler isso ela via
 * a tela de entrada como se o clique não tivesse funcionado.
 */
export function erroDoLink(endereco: Pick<Location, "hash" | "search"> = window.location): string | null {
  const motivo = [endereco.search, endereco.hash.replace(/^#/, "")]
    .map((trecho) => new URLSearchParams(trecho))
    .map((p) => p.get("error_description") ?? p.get("error"))
    .find(Boolean);
  return motivo ? mensagemErroAuth(motivo) : null;
}
