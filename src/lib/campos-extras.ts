import type { Database, Json } from "@/integrations/supabase/types";
import { formatarData, formatarMoeda, formatarNumero } from "@/lib/formato";
import { CADASTRO_FIELDS } from "@/lib/contact-options";

export type CampoExtra = Database["public"]["Tables"]["custom_field_definitions"]["Row"];
export type EntidadeComCampos = "contacts" | "companies" | "deals";
export type ValoresExtras = Record<string, Json | undefined>;

/**
 * Chaves de `contacts.metadata` que já têm dono. Um campo personalizado chamado "Cidade"
 * gravaria por cima da cidade da ficha.
 */
const CHAVES_DO_CONTATO = new Set([
  "pais", "cidade", "interesse", "empresa_manual", "source", "importado_em", "area_atuacao",
  ...CADASTRO_FIELDS.map((c) => c.key),
]);

/** "Número do CRM" → "numero_do_crm": o código com que o valor é gravado, sem acento nem espaço. */
export const codigoDoCampo = (rotulo: string) =>
  rotulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export const codigoReservado = (entidade: EntidadeComCampos, codigo: string) =>
  entidade === "contacts" && CHAVES_DO_CONTATO.has(codigo);

export const valoresDe = (json: unknown): ValoresExtras =>
  json && typeof json === "object" && !Array.isArray(json) ? (json as ValoresExtras) : {};

export const opcoesDoCampo = (c: CampoExtra): string[] =>
  Array.isArray(c.options) ? c.options.filter((o): o is string => typeof o === "string") : [];

const vazio = (v: Json | undefined) =>
  v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

/** O primeiro obrigatório sem resposta. Em "Sim ou não", desmarcado é resposta. */
export const obrigatorioFaltando = (campos: CampoExtra[], valores: ValoresExtras): CampoExtra | null =>
  campos.find((c) => c.is_required && c.field_type !== "checkbox" && vazio(valores[c.field_key])) ?? null;

/** O valor como se lê na ficha; vazio quando não foi preenchido. */
export function textoDoCampo(c: CampoExtra, v: Json | undefined): string {
  if (vazio(v)) return "";
  if (Array.isArray(v)) return v.join(", ");
  if (c.field_type === "checkbox") return v === true || v === "true" ? "Sim" : "Não";
  if (c.field_type === "date" && typeof v === "string") return formatarData(v);
  if (c.field_type === "currency" && typeof v === "number") return formatarMoeda(v);
  if (c.field_type === "number" && typeof v === "number") return formatarNumero(v);
  return String(v);
}
