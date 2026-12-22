/**
 * Grava o número da empresa, venha do QR code ou da lista da Meta.
 *
 * As duas formas de conectar escreviam a linha cada uma do seu jeito, com a mesma
 * tradução de erro repetida.
 */
// deno-lint-ignore no-explicit-any
type Admin = any;

const COLUNAS = "id, phone_number_id, instance_name, display_phone_number, verified_name, daily_send_limit";

export type NumeroDaEmpresa = {
  orgId: string;
  /** Quem conectou. Só registro: o número não é dela. */
  userId: string;
  provider: string;
  /** Meta: phone_number_id. Evolution: nome da instância, que ocupa as duas colunas. */
  numeroId: string;
  instancia: string | null;
  telefone: string | null;
  nome: string | null;
};

export type Gravacao =
  | { ok: true; conexao: Record<string, unknown> }
  | { ok: false; status: number; erro: string };

/**
 * Idempotente: `consultar` do QR code roda em intervalo, e o segundo "conectado" não pode
 * bater no índice único e virar erro DEPOIS de ter dado certo.
 */
export async function gravarNumeroDaEmpresa(admin: Admin, n: NumeroDaEmpresa): Promise<Gravacao> {
  const { data: existente } = await admin
    .from("whatsapp_connections").select(COLUNAS)
    .eq("org_id", n.orgId).eq("scope_type", "org").eq("is_active", true)
    .maybeSingle();

  if (existente && existente.phone_number_id !== n.numeroId) {
    return { ok: false, status: 409, erro: "A empresa já tem um número conectado. Desconecte o atual antes de conectar outro." };
  }
  if (existente) {
    // O telefone às vezes só aparece na segunda consulta, então isto não é redundante.
    const { data } = await admin
      .from("whatsapp_connections")
      .update({
        display_phone_number: n.telefone ?? existente.display_phone_number,
        verified_name: n.nome ?? existente.verified_name,
      })
      .eq("id", existente.id).select(COLUNAS).single();
    return { ok: true, conexao: data ?? existente };
  }

  const { data: criada, error } = await admin
    .from("whatsapp_connections")
    .insert({
      org_id: n.orgId,
      user_id: null,
      connected_by: n.userId,
      scope_type: "org",
      provider: n.provider,
      phone_number_id: n.numeroId,
      instance_name: n.instancia,
      display_phone_number: n.telefone,
      verified_name: n.nome,
      is_active: true,
    })
    .select(COLUNAS).single();
  if (!error) return { ok: true, conexao: criada };

  // 23505 nos dois índices parciais, com saídas diferentes.
  if (error.code !== "23505") return { ok: false, status: 500, erro: error.message };
  const texto = `${error.message} ${error.details ?? ""}`;
  return {
    ok: false,
    status: 409,
    erro: texto.includes("whatsapp_connections_number_key")
      ? "Este número já está conectado. Se era o número de alguém da equipe, desconecte-o na lista de números pessoais."
      : "A empresa já tem um número conectado. Desconecte o atual antes de conectar outro.",
  };
}
