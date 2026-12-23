import { lerPagamento, type PagamentoPeloLink } from "@/lib/api/orcamentos";

/** O que muda na página que o cliente abre, enquanto se edita. */
export type NoLink = { mensagem: string; pedir_assinatura: boolean; pix: boolean; entrada: string; endereco: string };

export function noLinkDe(o: { mensagem?: string | null; pedir_assinatura?: boolean; pagamento?: unknown } | null | undefined): NoLink {
  const p = lerPagamento(o?.pagamento);
  return { mensagem: o?.mensagem ?? "", pedir_assinatura: o?.pedir_assinatura ?? false, pix: p.pix, entrada: p.entrada ? String(p.entrada) : "", endereco: p.link ?? "" };
}

const enderecoOk = (s: string) => { try { return new URL(s).protocol === "https:"; } catch { return false; } };

export const problemasNoLink = (v: NoLink) => ({
  entrada: !v.pix || !v.entrada.trim() || (/^\d{1,2}$/.test(v.entrada.trim()) && Number(v.entrada) >= 1) ? null : "De 1 a 99.",
  endereco: !v.endereco.trim() || enderecoOk(v.endereco.trim()) ? null : "Cole o endereço completo, começando com https://",
});

export const paraGravarNoLink = (v: NoLink): { mensagem: string | null; pedir_assinatura: boolean; pagamento: PagamentoPeloLink } => ({
  mensagem: v.mensagem.trim() || null,
  pedir_assinatura: v.pedir_assinatura,
  pagamento: { pix: v.pix, entrada: v.pix && v.entrada.trim() ? Number(v.entrada) : null, link: v.endereco.trim() || null },
});
