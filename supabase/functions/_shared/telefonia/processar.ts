/** Do áudio guardado até o resumo. Cada etapa fica escrita na ligação: a tela diz onde parou. */
import { travaDaEmpresa } from "../acesso.ts";
import { hmac } from "./twilio.ts";
import { pedirTranscricao, resumir, type Fala } from "./ia.ts";

// deno-lint-ignore no-explicit-any
type Banco = any;
export type Segredos = { org_id: string; auth_token: string; api_key_sid: string; api_key_secret: string; deepgram_key: string | null; anthropic_key: string | null };

export const enderecoDoWebhook = () => `${Deno.env.get("SUPABASE_URL")}/functions/v1/ligacao-webhook`;

export const etapa = (db: Banco, id: string, campos: Record<string, unknown>) =>
  db.from("ligacoes").update({ erro: null, ...campos, etapa_em: new Date().toISOString() }).eq("id", id).throwOnError();

export const falhou = (db: Banco, id: string, e: unknown) =>
  etapa(db, id, { etapa: "falhou", erro: (e instanceof Error ? e.message : String(e)).slice(0, 300) });

/** O segredo do retorno sai da chave da empresa e do número da ligação: nada a guardar. */
export const selo = async (chave: string, id: string) =>
  Array.from(new Uint8Array(await hmac("SHA-256", chave, id)), (b) => b.toString(16).padStart(2, "0")).join("");

export async function transcrever(db: Banco, s: Segredos, l: { id: string; gravacao: string }) {
  if (!s.deepgram_key) return etapa(db, l.id, { etapa: "pronta" });
  await etapa(db, l.id, { etapa: "transcrevendo" });
  const { data, error } = await db.storage.from("ligacoes").createSignedUrl(l.gravacao, 3600);
  if (error || !data) throw new Error("O áudio desta ligação não foi encontrado.");
  await pedirTranscricao(s.deepgram_key, data.signedUrl, `${enderecoDoWebhook()}?passo=transcricao&ligacao=${l.id}&selo=${await selo(s.deepgram_key, l.id)}`);
}

export async function resumirLigacao(db: Banco, s: Segredos, l: { id: string; created_at: string }, falas: Fala[]) {
  // Caixa postal e "liga depois" não rendem resumo: a transcrição já diz tudo.
  if (!s.anthropic_key || falas.reduce((n, f) => n + f.texto.length, 0) < 80 || await travaDaEmpresa(db, s.org_id, "ia")) return etapa(db, l.id, { etapa: "pronta" });
  await etapa(db, l.id, { etapa: "resumindo" });
  const quando = new Date(l.created_at).toLocaleDateString("pt-BR", { dateStyle: "full", timeZone: "America/Sao_Paulo" });
  await etapa(db, l.id, { etapa: "pronta", resumo: await resumir(s.anthropic_key, falas, quando) });
}

/** Responde já e continua trabalhando: o provedor desiste de esperar em 15 segundos e repete. */
export function depois(trabalho: Promise<unknown>) {
  // deno-lint-ignore no-explicit-any
  const er = (globalThis as any).EdgeRuntime;
  const seguro = trabalho.catch((e) => console.error("ligacao", e));
  if (er?.waitUntil) { er.waitUntil(seguro); return Promise.resolve(); }
  return seguro;
}
