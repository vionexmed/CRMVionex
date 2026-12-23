import { AtSign, Clock, FileText, HelpCircle, Image, Link2, MessageSquare, Mic, Play, Reply, Send, Sparkles, Tag, Timer, UsersRound, Video, type TipoIcone } from "@/components/icones";
import { temPalavras, type Acao, type Bloco, type Condicao, type Fluxo, type Gatilho, type TipoDeBloco, type TipoDeGatilho, type TipoDeParte } from "@/lib/atendente";
import { pluralizar } from "@/lib/formato";

export const CATALOGO: Record<TipoDeBloco, { nome: string; descricao: string; icone: TipoIcone; cor: string }> = {
  inicio: { nome: "Início", descricao: "Quando alguém escreve", icone: Play, cor: "bg-success-soft text-success" },
  mensagem: { nome: "Mensagem", descricao: "Texto, imagem, vídeo, áudio, arquivo ou link", icone: MessageSquare, cor: "bg-accent text-accent-foreground" },
  pergunta: { nome: "Pergunta", descricao: "Botões ou resposta livre, cada uma para um lado", icone: HelpCircle, cor: "bg-warning-soft text-warning" },
  ia: { nome: "Conversa com IA", descricao: "A IA conversa até entender", icone: Sparkles, cor: "bg-info-soft text-info" },
  condicao: { nome: "Condição", descricao: "Aberto ou fechado, novo ou cliente", icone: Clock, cor: "bg-neutral-soft text-neutral" },
  acao: { nome: "Ação", descricao: "Tag, tarefa, negócio ou responsável", icone: Tag, cor: "bg-neutral-soft text-neutral" },
  equipe: { nome: "Chamar a equipe", descricao: "Uma pessoa assume a conversa", icone: UsersRound, cor: "bg-destructive-soft text-destructive" },
};
/** O que se pode acrescentar. O início já nasce no quadro, e é um só. */
export const DA_PALETA = ["mensagem", "pergunta", "ia", "condicao", "acao", "equipe"] as const satisfies readonly TipoDeBloco[];
/** O tipo que viaja no arrastar da paleta para o quadro. */
export const ARRASTADO = "application/x-bloco";

const CONDICOES: Record<Condicao, string> = { aberto: "A empresa está aberta?", lead: "É um lead novo?", primeira: "É a primeira conversa?", segue: "Segue o perfil?" };
const ACOES: Record<Acao, string> = { tag: "Pôr a tag", tarefa: "Criar a tarefa", responsavel: "Definir o responsável", negocio: "Colocar no funil" };

export const TIPOS_DE_PARTE: Record<TipoDeParte, { nome: string; icone: TipoIcone }> = {
  texto: { nome: "Texto", icone: MessageSquare }, imagem: { nome: "Imagem", icone: Image }, video: { nome: "Vídeo", icone: Video },
  audio: { nome: "Áudio", icone: Mic }, arquivo: { nome: "Arquivo", icone: FileText }, link: { nome: "Link", icone: Link2 }, espera: { nome: "Pausa", icone: Timer },
};
/** Com o que um fluxo do Instagram começa. */
export const GATILHO: Record<TipoDeGatilho, { nome: string; descricao: string; icone: TipoIcone; cor: string }> = {
  comentario: { nome: "Comentário", descricao: "Comentou num post ou reel", icone: MessageSquare, cor: "bg-accent text-accent-foreground" },
  direct: { nome: "Mensagem no direct", descricao: "Escreveu para o perfil", icone: Send, cor: "bg-info-soft text-info" },
  story_resposta: { nome: "Resposta ao story", descricao: "Respondeu ou reagiu a um story seu", icone: Reply, cor: "bg-warning-soft text-warning" },
  story_mencao: { nome: "Marcação no story", descricao: "Marcou o perfil no próprio story", icone: AtSign, cor: "bg-success-soft text-success" },
  live: { nome: "Comentário na live", descricao: "Comentou durante uma live sua", icone: Video, cor: "bg-destructive-soft text-destructive" },
};
/** O gatilho numa frase: “quero” ou “preço” num comentário. */
export function resumoDoGatilho(g: Gatilho): string {
  const lista = temPalavras(g.tipo) ? g.palavras.split(",").map((p) => p.trim()).filter(Boolean) : [];
  const palavras = lista.length ? ` “${lista.slice(0, 3).join("”, “")}”${lista.length > 3 ? ` e mais ${lista.length - 3}` : ""}` : "";
  switch (g.tipo) {
    case "comentario": return `Comentou${palavras} em ${g.publicacoes.length ? `${g.publicacoes.length} ${pluralizar(g.publicacoes.length, "publicação", "publicações")}` : "qualquer publicação"}`;
    case "live": return `Comentou${palavras} na live`;
    case "story_resposta": return `Respondeu${palavras} a um story`;
    case "story_mencao": return "Marcou o perfil no story";
    case "direct": return palavras ? `Escreveu${palavras} no direct` : "Escreveu no direct";
  }
}
/** O texto do bloco no quadro. Vazio: ainda falta escrever. `nomes`: das pessoas e das etapas do funil. */
export function resumoDoBloco(b: Bloco, nomes: Record<string, string>, gatilho?: Gatilho): string {
  if (b.tipo === "inicio") return gatilho ? resumoDoGatilho(gatilho) : "Chega uma mensagem no WhatsApp";
  if (b.tipo === "condicao") return CONDICOES[b.condicao];
  if (b.tipo === "acao") return b.valor.trim() ? `${ACOES[b.acao]}: ${nomeDoValor(b.acao, b.valor, nomes)}` : "";
  if (b.tipo === "ia") return b.texto.trim() || "Tira dúvidas com o que sabe da empresa";
  if (b.tipo === "equipe") return b.texto.trim() || "Avisa a pessoa e abre a tarefa";
  if (b.tipo === "mensagem") { const p = b.partes.find((x) => x.tipo === "texto" && x.texto.trim()) ?? b.partes.find((x) => x.caminho); return p ? p.texto.trim() || p.nome || TIPOS_DE_PARTE[p.tipo].nome : ""; }
  return b.texto.trim();
}
/** Pessoa e etapa são gravadas pelo id. */
export const nomeDoValor = (tipo: string, valor: string, nomes: Record<string, string>) =>
  tipo === "responsavel" ? nomes[valor] ?? "alguém que saiu da equipe" : tipo === "negocio" ? nomes[valor] ?? "uma etapa que não existe mais" : valor;
/** Como chamar um bloco numa lista: o nome dado a ele, o começo do texto ou o nome do tipo. */
export function rotuloDoBloco(b: Bloco): string {
  if (b.titulo.trim()) return b.titulo.trim();
  const t = b.tipo === "acao" ? (b.acao === "tag" || b.acao === "tarefa" ? b.valor : ACOES[b.acao]) : b.tipo === "condicao" ? CONDICOES[b.condicao] : b.tipo === "mensagem" ? resumoDoBloco(b, {}) : b.texto.trim();
  return t ? `${CATALOGO[b.tipo].nome}: ${t.length > 40 ? `${t.slice(0, 40)}…` : t}` : CATALOGO[b.tipo].nome;
}
export type ModeloDeFluxo = { id: string; nome: string; descricao: string; fluxo: Fluxo };
