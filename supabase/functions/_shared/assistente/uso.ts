/**
 * Se a empresa tem a IA no plano, com a chave de quem ela roda e até quando. Toda ajuda da IA à
 * equipe passa por `abrirIa`: esconder o botão não impede ninguém de chamar a função.
 */
import { motivoDaIa } from "../atendente/ia.ts";

// deno-lint-ignore no-explicit-any
type Banco = any;
type Recusa = { ok: false; status: number; erro: string };
export type FeitoComIa<T> = { ok: true; valor: T } | Recusa;

/** O agente tem limite próprio: uma pergunta a ele custa bem mais que uma sugestão. */
const CONTAS = {
  sugestao: { reservar: "reservar_ia", devolver: "devolver_ia", acabou: "A empresa já usou toda a IA deste mês. Ela volta no dia 1º." },
  agente: { reservar: "reservar_agente", devolver: "devolver_agente", acabou: "A empresa já usou todas as perguntas ao agente deste mês. Elas voltam no dia 1º." },
} as const;

/** Reserva um uso. Quem chama tem de avisar `falhou`, que devolve o uso e diz o que mostrar. */
export async function abrirIa(db: Banco, orgId: string, conta: keyof typeof CONTAS): Promise<{ ok: true; chave: string; falhou: (e: unknown) => Promise<string> } | Recusa> {
  const [{ data: plano }, { data: propria }] = await Promise.all([
    db.from("ia_da_empresa").select("ligada").eq("org_id", orgId).maybeSingle(),
    db.from("atendente_secrets").select("anthropic_key").eq("org_id", orgId).maybeSingle(),
  ]);
  if (plano?.ligada !== true) return { ok: false, status: 403, erro: "A IA não faz parte do plano da sua empresa." };
  // A empresa que trouxe a própria chave paga o próprio uso; as outras usam a da plataforma, com limite.
  const daPlataforma = !propria?.anthropic_key;
  const chave = propria?.anthropic_key ?? Deno.env.get("ANTHROPIC_API_KEY");
  if (!chave) return { ok: false, status: 503, erro: "A IA ainda não foi ligada nesta plataforma." };
  const { reservar, devolver, acabou } = CONTAS[conta];
  if (daPlataforma) {
    const { data: cabe } = await db.rpc(reservar, { _org: orgId }).throwOnError();
    if (!cabe) return { ok: false, status: 429, erro: acabou };
  }
  return {
    ok: true, chave,
    falhou: async (e) => {
      if (daPlataforma) await db.rpc(devolver, { _org: orgId });
      console.error("ia da equipe", e instanceof Error ? e.message : e);
      // Chave recusada ou sem crédito, quando é a da plataforma, não é assunto da empresa.
      return daPlataforma ? "A IA não respondeu agora. Tente de novo em instantes." : motivoDaIa(e);
    },
  };
}

export async function comIa<T>(db: Banco, orgId: string, fazer: (chave: string) => Promise<T>): Promise<FeitoComIa<T>> {
  const ia = await abrirIa(db, orgId, "sugestao");
  if (!ia.ok) return ia;
  try {
    return { ok: true, valor: await fazer(ia.chave) };
  } catch (e) {
    return { ok: false, status: 502, erro: await ia.falhou(e) };
  }
}
