import { AlertOctagon, Archive, Clock, Importante, Inbox, Mail, SendHorizonal, Star, Trash2, type TipoIcone } from "@/components/icones";
import type { Email } from "@/lib/api/emails";
import { textoParaHtml } from "@/lib/email-composto";
import { formatarDataHora } from "@/lib/formato";

/** As regras da caixa de e-mail, sem React: em que pasta está, a quem responder, até quando adiar. */

export type Pasta = "inbox" | "starred" | "snoozed" | "important" | "sent" | "archive" | "spam" | "trash" | "all";

export const PASTAS: { id: Pasta; rotulo: string; icone: TipoIcone }[] = [
  { id: "inbox", rotulo: "Caixa de entrada", icone: Inbox },
  { id: "starred", rotulo: "Com estrela", icone: Star },
  { id: "important", rotulo: "Importantes", icone: Importante },
  { id: "snoozed", rotulo: "Adiados", icone: Clock },
  { id: "sent", rotulo: "Enviados", icone: SendHorizonal },
  { id: "archive", rotulo: "Arquivados", icone: Archive },
  { id: "spam", rotulo: "Spam", icone: AlertOctagon },
  { id: "trash", rotulo: "Lixeira", icone: Trash2 },
  { id: "all", rotulo: "Todos", icone: Mail },
];
export const pastaValida = (id: string | null): Pasta => PASTAS.find((p) => p.id === id)?.id ?? "inbox";
export const rotuloDaPasta = (id: Pasta) => PASTAS.find((p) => p.id === id)!.rotulo;

export const adiado = (e: Email, agora = new Date()) => !!e.snoozed_until && new Date(e.snoozed_until) > agora;
export const quandoFoi = (e: Email) => e.sent_at ?? e.created_at ?? "";

/** Lixeira e spam são exclusivos: o que está neles não aparece em nenhuma outra pasta. */
export function naPasta(e: Email, pasta: Pasta, agora = new Date()): boolean {
  if (pasta === "trash") return !!e.is_trashed;
  if (e.is_trashed) return false;
  if (pasta === "spam") return !!e.is_spam;
  if (e.is_spam) return false;
  switch (pasta) {
    case "archive": return e.is_archived;
    case "starred": return !!e.is_starred;
    case "snoozed": return adiado(e, agora);
    case "important": return e.importance === "high";
    case "sent": return e.direction === "outbound";
    case "inbox": return e.direction === "inbound" && !e.is_archived && !adiado(e, agora);
    default: return true;
  }
}

/** O número ao lado da pasta: o que falta ler na entrada e no spam, e o que voltará dos adiados. */
export function numeroDaPasta(emails: Email[], pasta: Pasta, agora = new Date()): number {
  if (pasta !== "inbox" && pasta !== "spam" && pasta !== "snoozed") return 0;
  return emails.filter((e) => naPasta(e, pasta, agora) && (pasta === "snoozed" || !e.is_read)).length;
}

/* ── Ações do Gmail ────────────────────────────────────────────────────────── */

export type AcaoDoGmail =
  | "arquivar" | "desarquivar" | "ler" | "nao_ler" | "spam" | "nao_spam"
  | "lixeira" | "restaurar" | "favoritar" | "desfavoritar" | "mover_para_pasta" | "tirar_da_pasta";

/** O que faz sentido oferecer para as mensagens escolhidas, pelo estado delas e não pela pasta aberta. */
export function acoesPara(emails: Email[]): AcaoDoGmail[] {
  if (emails.length === 0) return [];
  if (emails.every((e) => e.is_trashed)) return ["restaurar"];
  if (emails.every((e) => e.is_spam)) return ["nao_spam", "lixeira"];
  if (emails.every((e) => e.direction === "outbound")) return ["lixeira"];
  return [emails.every((e) => e.is_archived) ? "desarquivar" : "arquivar", "lixeira", "spam"];
}

/* ── Responder e encaminhar ────────────────────────────────────────────────── */

export type ModoDeResposta = "responder" | "todos" | "encaminhar";

const soEndereco = (e: string) => (e.match(/<([^>]+)>/)?.[1] ?? e).trim().toLowerCase();

/** Responder a um e-mail que EU enviei continua a conversa com quem o recebeu, e não comigo. */
export function destinatariosDaResposta(email: Email, modo: "responder" | "todos", minhaConta: string): { para: string[]; cc: string[] } {
  const minha = minhaConta.toLowerCase();
  const enviado = email.direction === "outbound";
  const base = enviado ? email.to_emails ?? [] : [email.from_email ?? ""];
  const vistos = new Set([minha]);
  const novos = (lista: string[]) => lista.map(soEndereco).filter((e) => e && !vistos.has(e) && vistos.add(e));
  const para = novos(base);
  if (modo === "responder") return { para, cc: [] };
  return { para: [...para, ...(enviado ? [] : novos(email.to_emails ?? []))], cc: novos(email.cc_emails ?? []) };
}

export const temMaisGente = (email: Email, minhaConta: string) => {
  const { para, cc } = destinatariosDaResposta(email, "todos", minhaConta);
  return para.length + cc.length > destinatariosDaResposta(email, "responder", minhaConta).para.length;
};

export const assuntoDoEncaminhado = (assunto: string | null) => {
  const a = assunto?.trim() || "(sem assunto)";
  return /^(fwd?|enc):/i.test(a) ? a : `Fwd: ${a}`;
};

/** O que se escreveu, seguido da mensagem original. `original` já vem limpo de scripts. */
export function corpoDoEncaminhado(texto: string, email: Email, original: string): string {
  const linhas = [
    `De: ${email.from_email ?? ""}`, `Data: ${formatarDataHora(quandoFoi(email))}`,
    `Assunto: ${email.subject ?? ""}`, `Para: ${(email.to_emails ?? []).join(", ")}`,
  ];
  return `${textoParaHtml(texto)}<div class="gmail_quote">${textoParaHtml(["Mensagem encaminhada", ...linhas].join("\n"))}${original}</div>`;
}

/* ── Adiar ─────────────────────────────────────────────────────────────────── */

export function opcoesDeAdiamento(agora = new Date()): { rotulo: string; ate: Date }[] {
  const daqui = (horas: number) => new Date(agora.getTime() + horas * 3_600_000);
  const as8 = (dias: number) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + dias, 8);
  const ateSegunda = (8 - agora.getDay()) % 7 || 7;
  return [
    { rotulo: "Daqui a 1 hora", ate: daqui(1) },
    { rotulo: "Daqui a 4 horas", ate: daqui(4) },
    { rotulo: "Amanhã às 8h", ate: as8(1) },
    // No domingo, "amanhã" já é a segunda-feira.
    ...(ateSegunda > 1 ? [{ rotulo: "Segunda-feira às 8h", ate: as8(ateSegunda) }] : []),
  ];
}
