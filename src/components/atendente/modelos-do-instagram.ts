import { montar, novaParte, novoBloco, novoGatilho } from "@/lib/atendente";
import type { ModeloDeFluxo } from "./catalogo";

const NO_DIRECT = ["Te mandei no direct! 💙", "Olha o seu direct 😉", "Acabei de te chamar no direct!"];
const link = (id: string, texto: string) => novaParte("link", id, { texto, nome: "Abrir o link" });

/** Por onde começar um fluxo do Instagram. Sem ramo: quem vende sapato e quem dá aula começam pelo mesmo. */
export const MODELOS_DO_INSTAGRAM: ModeloDeFluxo[] = [
  {
    id: "comentou", nome: "Comentou, recebe o link", descricao: "Responde em público, chama no direct e entrega o link depois do toque no botão.",
    fluxo: montar([
      novoBloco("pergunta", "convite", { texto: "{saudacao}! Vi o seu comentário. Posso te mandar o link por aqui?", opcoes: true, caminhos: [{ id: "sim", nome: "Quero o link", quando: "sim, quero, manda, pode, claro" }] }),
      novoBloco("mensagem", "entrega", { partes: [link("l", "Prontinho! É só tocar aqui embaixo.")] }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Veio do comentário" }),
      novoBloco("equipe", "pessoa"),
    ], "inicio seguir convite\nconvite sim entrega\nentrega seguir marcar\nconvite outra pessoa", novoGatilho("comentario", { palavras: "quero, link, eu quero", respostas: NO_DIRECT })),
  },
  {
    id: "seguidores", nome: "Só para quem segue", descricao: "Confere se a pessoa segue o perfil antes de entregar. Quem não segue recebe o convite.",
    fluxo: montar([
      novoBloco("pergunta", "convite", { texto: "{saudacao}! Que bom que você se interessou. Toque no botão para receber.", opcoes: true, caminhos: [{ id: "sim", nome: "Quero receber", quando: "sim, quero, manda, pode, claro" }] }),
      novoBloco("condicao", "confere", { condicao: "segue" }),
      novoBloco("mensagem", "entrega", { partes: [link("l", "Obrigado por seguir a gente! Aqui está.")] }),
      novoBloco("pergunta", "falta", { texto: "Falta só seguir o nosso perfil. Quando seguir, toque no botão.", opcoes: true, caminhos: [{ id: "ja", nome: "Já estou seguindo", quando: "segui, já sigo, pronto, feito" }] }),
    ], "inicio seguir convite\nconvite sim confere\nconfere sim entrega\nconfere nao falta\nfalta ja confere", novoGatilho("comentario", { palavras: "quero, eu quero", respostas: NO_DIRECT })),
  },
  {
    id: "marcou", nome: "Agradecer a marcação", descricao: "Responde na hora quem marca o seu perfil no próprio story.",
    fluxo: montar([
      novoBloco("mensagem", "obrigado", { texto: "Que alegria ver você marcando a gente, {nome}! Obrigado pelo carinho 💙" }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Marcou no story" }),
    ], "inicio seguir obrigado\nobrigado seguir marcar", novoGatilho("story_mencao")),
  },
  {
    id: "story", nome: "Respondeu ao story", descricao: "Aproveita quem reagiu ao seu story e descobre se quer saber mais.",
    fluxo: montar([
      novoBloco("pergunta", "gostou", { texto: "Oi, {nome}! Que bom que você gostou. Quer saber mais?", opcoes: true, espera: 180, caminhos: [
        { id: "mais", nome: "Quero saber mais", quando: "sim, quero, preço, valor, como funciona" }, { id: "nao", nome: "Só passei para ver", quando: "não, agora não, só olhando" },
      ] }),
      novoBloco("equipe", "pessoa", { texto: "Perfeito! Já chamei alguém da equipe para te explicar tudo por aqui." }),
      novoBloco("mensagem", "tchau", { texto: "Combinado! Qualquer coisa, é só chamar 😊" }),
    ], "inicio seguir gostou\ngostou mais pessoa\ngostou nao tchau\ngostou outra pessoa", novoGatilho("story_resposta")),
  },
  {
    id: "menu", nome: "Menu no direct", descricao: "Recebe qualquer mensagem, mostra as opções e leva cada pessoa para o lugar certo.",
    fluxo: montar([
      novoBloco("pergunta", "menu", { texto: "{saudacao}, {nome}! Aqui é da {empresa}. Como posso ajudar?", opcoes: true, espera: 180, caminhos: [
        { id: "comprar", nome: "Quero comprar", quando: "comprar, preço, valor, orçamento, quanto custa" }, { id: "duvida", nome: "Tenho uma dúvida", quando: "dúvida, pergunta, como funciona" }, { id: "cliente", nome: "Já sou cliente", quando: "problema, pedido, reclamação" },
      ] }),
      novoBloco("pergunta", "produto", { texto: "Boa! O que você está procurando?", guardar: "O que procura" }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Quer comprar" }),
      novoBloco("pergunta", "conta", { texto: "Pode mandar. Me conta em uma mensagem.", guardar: "O que precisa" }),
      novoBloco("equipe", "pessoa", { texto: "Anotado! Alguém da equipe continua com você por aqui." }),
    ], "inicio seguir menu\nmenu comprar produto\nmenu duvida conta\nmenu cliente conta\nmenu outra conta\nproduto outra marcar\nmarcar seguir pessoa\nconta outra pessoa", novoGatilho("direct")),
  },
  {
    id: "ia", nome: "Direct com IA", descricao: "A IA tira dúvidas com o que sabe da empresa e chama alguém quando a pessoa quer fechar.",
    fluxo: montar([
      novoBloco("ia", "conversa", { texto: "Cumprimente, tire dúvidas e descubra o que a pessoa procura e para quando.", espera: 180, caminhos: [{ id: "comprar", nome: "Quer comprar", quando: "quer fechar, agendar ou receber um orçamento" }] }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Quer comprar" }),
      novoBloco("equipe", "vendas", { texto: "Já chamei alguém da equipe para fechar com você por aqui." }),
      novoBloco("equipe", "pessoa"),
    ], "inicio seguir conversa\nconversa comprar marcar\nmarcar seguir vendas\nconversa nao_sabe pessoa", novoGatilho("direct")),
  },
  {
    id: "live", nome: "Pedidos na live", descricao: "Quem comenta a palavra durante a live recebe um direct na hora.",
    fluxo: montar([
      novoBloco("pergunta", "convite", { texto: "Oi! Vi o seu comentário na live. Posso te mandar os detalhes?", opcoes: true, caminhos: [{ id: "sim", nome: "Quero os detalhes", quando: "sim, quero, manda, pode" }] }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Veio da live" }),
      novoBloco("equipe", "pessoa", { texto: "Já chamei alguém da equipe para te atender por aqui." }),
    ], "inicio seguir convite\nconvite sim marcar\nconvite outra marcar\nmarcar seguir pessoa", novoGatilho("live", { palavras: "quero, eu quero" })),
  },
  { id: "vazio", nome: "Em branco", descricao: "Você escolhe como começa e monta o resto.", fluxo: montar([], "", novoGatilho("comentario")) },
];
