/**
 * A conta do orçamento mora em `supabase/functions/_shared/orcamento/conta.ts`, a mesma que a página
 * do cliente e o comprovante usam. Aqui fica só o que é do CRM.
 */
import { venceu } from "../../supabase/functions/_shared/orcamento/conta";

export {
  aplicarEscolha, hojeNoBrasil, totaisDoOrcamento, totalDoItem, venceu, type ItemCalculavel, type TipoDeItem,
} from "../../supabase/functions/_shared/orcamento/conta";

/**
 * O token do link público: 32 bytes de `crypto.getRandomValues`, em hex. Sequencial ou curto
 * deixaria adivinhar o orçamento do vizinho, e com ele o preço que você cobra dele.
 */
export function novoToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

/**
 * O estado real, com a validade levada em conta. `expirado` é DERIVADO e não gravado: um cron
 * mudando status à meia-noite erraria em fuso e deixaria o CRM discordando da página do cliente.
 */
export function estadoDoOrcamento(o: { status: string; valido_ate: string | null }): string {
  if (o.status === "aprovado" || o.status === "recusado") return o.status;
  return venceu(o.valido_ate) ? "expirado" : o.status;
}
