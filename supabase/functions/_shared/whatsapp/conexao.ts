/**
 * Por qual número a mensagem sai.
 *
 * O número é da EMPRESA e a equipe inteira atende por ele. Ainda existem números
 * pessoais, de antes disso: servem só ao dono, até alguém desligar.
 *
 * Sem Deno aqui: a escolha é função pura, e os testes a importam direto.
 */

export type Conexao = {
  id: string;
  user_id: string | null;
  scope_type: string;
  provider: string | null;
  phone_number_id: string;
  instance_name: string | null;
  display_phone_number: string | null;
};

export const COLUNAS_DA_CONEXAO =
  "id, user_id, scope_type, provider, phone_number_id, instance_name, display_phone_number";

/**
 * 1º o número por onde a conversa já corre: quem escreveu para um número e recebe a
 * resposta de outro não reconhece quem é. 2º o da empresa. 3º o pessoal de quem envia.
 *
 * O número pessoal de OUTRA pessoa nunca é escolhido, nem quando a conversa veio por
 * ele: seria escrever em nome de um colega.
 */
export function escolherConexao(
  ativas: Conexao[],
  quem: { userId: string | null; daConversa?: string | null },
): Conexao | null {
  const podeUsar = ativas.filter((c) => c.scope_type === "org" || (!!quem.userId && c.user_id === quem.userId));
  return podeUsar.find((c) => c.id === quem.daConversa)
    ?? podeUsar.find((c) => c.scope_type === "org")
    ?? podeUsar[0]
    ?? null;
}

/** Meta: phone_number_id. Evolution: nome da instância. */
export const origemDa = (c: Conexao): string => c.instance_name ?? c.phone_number_id;

// Só o que se usa do cliente: importar o tipo de esm.sh quebraria o tsc dos testes.
// deno-lint-ignore no-explicit-any
type Admin = { from(tabela: string): any; rpc(nome: string, args: Record<string, unknown>): any };

/** A conexão certa para falar com `para`, lida do banco. */
export async function conexaoParaEnviar(
  admin: Admin,
  p: { orgId: string; userId: string | null; contactId: string | null; para: string },
): Promise<Conexao | null> {
  const { data: ativas } = await admin
    .from("whatsapp_connections").select(COLUNAS_DA_CONEXAO)
    .eq("org_id", p.orgId).eq("is_active", true);
  const lista = (ativas ?? []) as Conexao[];
  if (lista.length < 2) return escolherConexao(lista, { userId: p.userId });

  const ultima = admin
    .from("whatsapp_messages").select("connection_id")
    .eq("org_id", p.orgId).eq("direction", "inbound").not("connection_id", "is", null)
    .order("created_at", { ascending: false }).limit(1);
  const { data } = await (p.contactId ? ultima.eq("contact_id", p.contactId) : ultima.eq("from_number", p.para)).maybeSingle();
  return escolherConexao(lista, { userId: p.userId, daConversa: (data?.connection_id as string | null) ?? null });
}

export const LIMITE_ATINGIDO =
  "O número da empresa chegou ao limite de mensagens de hoje. O teto evita que o WhatsApp bloqueie o número.";

/** Conta o envio no teto diário do número. Falso quando o teto acabou. */
export async function reservarEnvio(admin: Admin, conexaoId: string): Promise<boolean> {
  const { data } = await admin.rpc("reserve_whatsapp_send", { _connection_id: conexaoId });
  return data === true;
}
