import { supabase } from "@/integrations/supabase/client";
import { aplicarEscolha, totaisDoOrcamento, type TipoDeItem } from "@/lib/orcamento-calculo";

export type ItemDaProposta = {
  id: string; nome: string; descricao: string | null; unidade: string; preco_unit: number; quantidade: number; desconto: number; total: number;
  tipo: TipoDeItem; escolhido: boolean; foto: string | null;
};
export type Mensagem = { id: string; autor: "cliente" | "equipe"; nome: string | null; texto: string; em: string };
export type PagamentoDaProposta = {
  /** Em %, quando não é o valor todo. */
  entrada: number | null; pix: boolean; link: boolean;
  /** Daqui para baixo, só depois de aprovado. */
  valor?: number; avisado?: boolean; endereco?: string | null; copia_e_cola?: string | null; recebedor?: string | null;
};
export type Proposta = {
  numero: number; titulo: string | null; empresa: string | null; cliente: string | null; contato: string | null; primeiro_nome: string | null; responsavel: string | null;
  /** `{ marca }` tem o formato de `settings`: passa pelo mesmo leitor. */
  marca?: unknown;
  emitente: { razao_social?: string; cnpj?: string; endereco?: string; telefone?: string; email?: string; site?: string };
  emitido_em: string; mensagem: string | null; condicoes: string | null; status: "rascunho" | "enviado" | "aprovado" | "recusado"; valido_ate: string | null; expirado: boolean;
  moeda: string; revisao: number; pedir_assinatura: boolean; itens: ItemDaProposta[]; desconto_geral: number; subtotal: number; desconto: number; total: number;
  decidido_em: string | null; decidido_por: string | null; motivo_recusa: string | null;
  comprovante: { codigo: string; nome: string; documento: string | null; assinatura: string | null; em: string; total: number } | null;
  pagamento: PagamentoDaProposta | null; conversa: Mensagem[];
  /** Quem abriu está logado na empresa que mandou. */
  equipe?: boolean;
};

const URL_FUNCAO = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/orcamento-publico`;

/** O que a função disse. `proposta` vem junto quando a recusa mudou o que a tela precisa mostrar. */
export class ErroDaProposta extends Error {
  constructor(message: string, readonly proposta: Proposta | null = null) { super(message); }
}

async function chamar(token: string, busca = "", corpo?: object) {
  // A sessão, se houver, só diz que quem abriu é da equipe. O cliente nunca tem uma desta empresa.
  const sessao = await supabase.auth.getSession().then((r) => r.data.session?.access_token, (): undefined => undefined);
  let r: Response, j: Record<string, unknown>;
  try {
    r = await fetch(`${URL_FUNCAO}?token=${encodeURIComponent(token)}${busca}`, {
      headers: { ...(sessao ? { Authorization: `Bearer ${sessao}` } : {}), ...(corpo ? { "Content-Type": "application/json" } : {}) },
      ...(corpo ? { method: "POST", body: JSON.stringify(corpo) } : {}),
    });
    j = await r.json();
  } catch {
    throw new ErroDaProposta("Sem conexão. Confira a internet e tente de novo.");
  }
  if (!r.ok) throw new ErroDaProposta(typeof j.error === "string" ? j.error : "Não foi possível abrir o orçamento.", j.numero ? (j as unknown as Proposta) : null);
  return j;
}

export const lerProposta = (token: string) => chamar(token) as unknown as Promise<Proposta>;
export const responder = (token: string, corpo: object) => chamar(token, "", { acao: "decidir", ...corpo }) as unknown as Promise<Proposta>;
export const avisarQuePagou = (token: string) => chamar(token, "", { acao: "pagou" }) as unknown as Promise<Proposta>;
type Conversa = Pick<Proposta, "conversa" | "status" | "revisao">;
/** Relê só a conversa: não conta como nova visita. */
export const lerConversa = (token: string) => chamar(token, "&so=conversa") as unknown as Promise<Conversa>;
export const perguntar = (token: string, corpo: { acao: "perguntar" | "renovar"; nome: string; texto: string }) => chamar(token, "", corpo) as unknown as Promise<Conversa>;

/** Os itens e a conta com o que está marcado agora. A escolha só vale no servidor quando o cliente aprova. */
export function comEscolha(p: Proposta, marcados: string[] | null) {
  // Sem opção escolhida ainda, `aplicarEscolha` recusa; a conta segue com o que já está marcado.
  const itens = p.decidido_em ? p.itens : aplicarEscolha(p.itens, marcados) ?? p.itens.map((i) => ({ ...i, escolhido: i.tipo === "incluido" || (marcados ? marcados.includes(i.id) : i.tipo === "opcional" && i.escolhido) }));
  return { itens, ...totaisDoOrcamento(itens, p.desconto_geral), faltaEscolher: !p.decidido_em && itens.some((i) => i.tipo === "alternativa") && !itens.some((i) => i.tipo === "alternativa" && i.escolhido) };
}

const GUARDADO = "orcamento:quem";
/** O nome que a pessoa digitou, para não pedir de novo na dúvida e na aprovação. */
export const nomeGuardado = (): string => { try { return localStorage.getItem(GUARDADO) ?? ""; } catch { return ""; } };
export const guardarNome = (nome: string) => { try { localStorage.setItem(GUARDADO, nome); } catch { /* janela privada */ } };
