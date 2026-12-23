import { Clock, HelpCircle, MessageSquare, Play, Sparkles, Tag, UsersRound, type TipoIcone } from "@/components/icones";
import type { Bloco, TipoDeBloco } from "@/lib/atendente";

export const CATALOGO: Record<TipoDeBloco, { nome: string; descricao: string; icone: TipoIcone; cor: string }> = {
  inicio: { nome: "Início", descricao: "Quando alguém escreve", icone: Play, cor: "bg-success-soft text-success" },
  mensagem: { nome: "Mensagem", descricao: "Manda um texto e segue", icone: MessageSquare, cor: "bg-accent text-accent-foreground" },
  pergunta: { nome: "Pergunta", descricao: "Cada resposta vai para um lado", icone: HelpCircle, cor: "bg-warning-soft text-warning" },
  ia: { nome: "Conversa com IA", descricao: "A IA conversa até entender", icone: Sparkles, cor: "bg-info-soft text-info" },
  condicao: { nome: "Condição", descricao: "Aberto ou fechado, novo ou cliente", icone: Clock, cor: "bg-neutral-soft text-neutral" },
  acao: { nome: "Ação", descricao: "Tag, tarefa ou responsável", icone: Tag, cor: "bg-neutral-soft text-neutral" },
  equipe: { nome: "Chamar a equipe", descricao: "Uma pessoa assume a conversa", icone: UsersRound, cor: "bg-destructive-soft text-destructive" },
};
/** O que se pode acrescentar. O início já nasce no quadro, e é um só. */
export const DA_PALETA = ["pergunta", "ia", "mensagem", "condicao", "acao", "equipe"] as const satisfies readonly TipoDeBloco[];
/** O tipo que viaja no arrastar da paleta para o quadro. */
export const ARRASTADO = "application/x-bloco";

const CONDICOES = { aberto: "A empresa está aberta?", lead: "É um lead novo?", primeira: "É a primeira conversa?" } as const;
const ACOES = { tag: "Pôr a tag", tarefa: "Criar a tarefa", responsavel: "Definir o responsável" } as const;

/** O texto do bloco no quadro. Vazio: ainda falta escrever. */
export function resumoDoBloco(b: Bloco, pessoas: Record<string, string>): string {
  if (b.tipo === "inicio") return "Chega uma mensagem no WhatsApp";
  if (b.tipo === "condicao") return CONDICOES[b.condicao];
  if (b.tipo === "acao") return b.valor.trim() ? `${ACOES[b.acao]}: ${b.acao === "responsavel" ? pessoas[b.valor] ?? "alguém que saiu da equipe" : b.valor}` : "";
  if (b.tipo === "ia") return b.texto.trim() || "Tira dúvidas com o que sabe da empresa";
  if (b.tipo === "equipe") return b.texto.trim() || "Avisa a pessoa e abre a tarefa";
  return b.texto.trim();
}
/** Como chamar um bloco numa lista: o começo do texto, ou o nome do tipo. */
export function rotuloDoBloco(b: Bloco): string {
  const t = b.tipo === "acao" ? b.valor : b.tipo === "condicao" ? CONDICOES[b.condicao] : b.texto.trim();
  return t ? `${CATALOGO[b.tipo].nome}: ${t.length > 40 ? `${t.slice(0, 40)}…` : t}` : CATALOGO[b.tipo].nome;
}
