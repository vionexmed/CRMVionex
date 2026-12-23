/**
 * O fluxo que a empresa desenha: blocos ligados por setas. Aqui estão o formato, o que cada
 * bloco faz (`andar`) e os modelos prontos. Sem Deno e sem banco, como `regras.ts`: o servidor
 * e o teste da tela andam pelo MESMO caminho.
 */
import { contemPalavra, estaAberto, lista, MAXIMO_POR_DIA, normalizar, objeto, preencher, um } from "./base.ts";
import { lerGatilho, pediuDeProposito, vemDeComentario, type Gatilho } from "./gatilho.ts";
import type { Config } from "./regras.ts";

export const TIPOS = ["inicio", "mensagem", "pergunta", "ia", "condicao", "acao", "equipe"] as const;
export type TipoDeBloco = (typeof TIPOS)[number];
/** Uma saída que a empresa cria. `quando` explica à IA (ou lista palavras) que resposta cai aqui. */
export type Caminho = { id: string; nome: string; quando: string };
export const PARTES = ["texto", "imagem", "video", "audio", "arquivo", "link", "espera"] as const;
export type TipoDeParte = (typeof PARTES)[number];
/** Uma coisa que o bloco manda, na ordem. `caminho` é onde o arquivo está guardado, e `texto` a legenda dele. No link: o endereço, o nome do botão e o texto acima. */
export type Parte = { id: string; tipo: TipoDeParte; texto: string; caminho: string; nome: string; segundos: number };
/** `segue`: a pessoa segue o perfil da empresa. Só o Instagram conta. */
export type Condicao = "aberto" | "lead" | "primeira" | "segue";
/** `negocio`: põe a pessoa numa etapa do funil. */
export type Acao = "tag" | "responsavel" | "tarefa" | "negocio";
export type Bloco = {
  id: string; tipo: TipoDeBloco; x: number; y: number;
  /** O nome que a empresa deu ao bloco. Só ela vê. */
  titulo: string;
  /** Mensagem: tudo o que ela manda. Pergunta: o que vai antes de perguntar. */
  partes: Parte[];
  texto: string; caminhos: Caminho[];
  /** Pergunta: os caminhos viram botões, onde o WhatsApp deixa, ou uma lista numerada. */
  opcoes: boolean;
  /** Pergunta: com que nome a resposta fica guardada. `nome` e `email` vão para o contato. */
  guardar: string;
  /** Minutos sem resposta até seguir por "Não respondeu". Zero: espera para sempre. */
  espera: number;
  condicao: Condicao; acao: Acao; valor: string;
};
export type Ligacao = { de: string; saida: string; para: string };
/** `gatilho`: só nos fluxos do Instagram. No WhatsApp, qualquer mensagem começa. */
export type Fluxo = { blocos: Bloco[]; ligacoes: Ligacao[]; gatilho?: Gatilho };
export type Canal = "whatsapp" | "instagram";
export const canalDo = (f: Fluxo): Canal => (f.gatilho ? "instagram" : "whatsapp");

export const LIMITES = { blocos: 80, caminhos: 8, partes: 10 } as const;
/** Segundos: mais que isso num bloco, e quem espera acha que ninguém vai responder. */
export const PAUSA_MAXIMA = 10;
/** Até 23 h: depois de 24 h sem a pessoa escrever, a Meta não deixa mandar texto livre. */
export const ESPERA_MAXIMA = 23 * 60;

const VAZIO: Bloco = { id: "", tipo: "mensagem", x: 0, y: 0, titulo: "", partes: [], texto: "", caminhos: [], opcoes: false, guardar: "", espera: 0, condicao: "aberto", acao: "tag", valor: "" };
export const novoBloco = (tipo: TipoDeBloco, id: string, m: Partial<Bloco> = {}): Bloco => emPartes({ ...VAZIO, id, tipo, ...m });
const PARTE: Parte = { id: "", tipo: "texto", texto: "", caminho: "", nome: "", segundos: 2 };
export const novaParte = (tipo: TipoDeParte, id: string, m: Partial<Parte> = {}): Parte => ({ ...PARTE, id, tipo, ...m });
/** Mensagem gravada quando o bloco era um texto só: o texto vira a primeira parte. */
function emPartes(b: Bloco): Bloco {
  if (b.tipo !== "mensagem" || (!b.texto && b.partes.length)) return b;
  return { ...b, texto: "", partes: b.partes.length ? b.partes : [novaParte("texto", "t", { texto: b.texto })] };
}
const ENDERECO = /^https?:\/\/[^\s/]+\.[^\s]+$/i;
/** O que a parte manda de verdade. Texto em branco, link sem endereço e arquivo por enviar não mandam nada. */
export const temConteudo = (p: Parte) => (p.tipo === "texto" ? !!p.texto.trim() : p.tipo === "link" ? ENDERECO.test(p.caminho) : p.tipo === "espera" || !!p.caminho);
export const nomeDoLink = (p: Pick<Parte, "nome">) => p.nome.trim().slice(0, 20).trim() || "Abrir";
const partesDe = (gravadas: unknown): Parte[] => {
  const vistas = new Set<string>();
  return lista(PARTE, gravadas, LIMITES.partes).map((p): Parte => ({ ...p, tipo: um(p.tipo, PARTES), segundos: Math.min(PAUSA_MAXIMA, Math.max(1, Math.round(p.segundos))) }))
    .filter((p) => p.id && !vistas.has(p.id) && vistas.add(p.id));
};

export function lerFluxo(gravado: unknown): Fluxo {
  const g = objeto(gravado);
  const vistos = new Set<string>();
  const blocos = lista(VAZIO, g.blocos, LIMITES.blocos).map((b): Bloco => emPartes({
    ...b, tipo: um(b.tipo, ["mensagem", ...TIPOS]), condicao: um(b.condicao, ["aberto", "lead", "primeira", "segue"]), acao: um(b.acao, ["tag", "responsavel", "tarefa", "negocio"]),
    espera: Math.min(ESPERA_MAXIMA, Math.max(0, Math.round(b.espera))),
    partes: partesDe(b.partes),
    caminhos: lista({ id: "", nome: "", quando: "" }, b.caminhos, LIMITES.caminhos).filter((c) => c.id),
  })).filter((b) => b.id && !vistos.has(b.id) && vistos.add(b.id) && (b.tipo !== "inicio" || b.id === "inicio"));
  if (!vistos.has("inicio")) blocos.unshift(novoBloco("inicio", "inicio"));
  const saidas = new Map(blocos.map((b) => [b.id, new Set(saidasDe(b).map((s) => s.id))]));
  const usadas = new Set<string>();
  const ligacoes = lista({ de: "", saida: "", para: "" }, g.ligacoes, 600).filter((l) => {
    const chave = `${l.de}:${l.saida}`;
    if (!saidas.get(l.de)?.has(l.saida) || !saidas.has(l.para) || l.para === "inicio" || usadas.has(chave)) return false;
    return usadas.add(chave);
  });
  return { blocos, ligacoes, ...(g.gatilho ? { gatilho: lerGatilho(g.gatilho) } : {}) };
}

/** 90 → "1 h 30 min". */
export const duracao = (min: number) => [min >= 60 ? `${Math.floor(min / 60)} h` : "", min % 60 ? `${min % 60} min` : ""].filter(Boolean).join(" ");

const SIM_NAO: Record<Condicao, [string, string]> = { aberto: ["Aberto", "Fechado"], lead: ["Lead novo", "Já é cliente"], primeira: ["Primeira conversa", "Já conversou antes"], segue: ["Segue o perfil", "Não segue"] };
/** Por onde se sai de um bloco, de cima para baixo. */
export function saidasDe(b: Bloco): { id: string; nome: string }[] {
  const caminhos = b.caminhos.map((c) => ({ id: c.id, nome: c.nome.trim() || "Sem nome" }));
  const prazo = b.espera > 0 ? [{ id: "sem_resposta", nome: `Não respondeu em ${duracao(b.espera)}` }] : [];
  switch (b.tipo) {
    case "equipe": return [];
    case "condicao": return SIM_NAO[b.condicao].map((nome, i) => ({ id: i ? "nao" : "sim", nome }));
    case "pergunta": return [...caminhos, { id: "outra", nome: caminhos.length ? "Qualquer outra resposta" : "Respondeu" }, ...prazo];
    case "ia": return [...caminhos, { id: "nao_sabe", nome: "Não soube responder" }, ...prazo];
    default: return [{ id: "seguir", nome: "" }];
  }
}
const destino = (f: Fluxo, de: string, saida: string) => f.ligacoes.find((l) => l.de === de && l.saida === saida)?.para ?? null;

// ---------- andar ----------
export type Situacao = {
  agora: Date; nome: string; empresa: string;
  comEquipe: boolean; lead: boolean;
  /** Nunca houve conversa com esta pessoa antes desta mensagem. */
  primeira: boolean;
  automaticasHoje: number; respostasDaIaHoje: number;
  /** Segue o perfil no Instagram. Nulo: ainda não dá para saber, e conta como quem não segue. */
  segue?: boolean | null;
};
/** Onde a conversa parou. `bloco` nulo: ainda não começou, ou terminou em `terminouEm`. */
export type Estado = { bloco: string | null; erros: number; dados: Record<string, string>; terminouEm: Date | null };
export const ESTADO_NOVO: Estado = { bloco: null, erros: 0, dados: {}, terminouEm: null };
export type Entrada = { tipo: "mensagem"; texto: string } | { tipo: "prazo" };
export type Passo = {
  bloco: string; tipo: "texto" | "arquivo" | "espera" | "publico" | Acao | "nome" | "email";
  /** Texto: já com as opções numeradas. Arquivo: a legenda. Espera: os segundos. Público: a resposta ao comentário. */
  valor: string;
  /** Pergunta com botões: o texto sem a lista e o nome de cada um. */
  botoes?: { texto: string; nomes: string[] };
  arquivo?: { tipo: "imagem" | "video" | "audio" | "arquivo"; caminho: string; nome: string };
  /** Texto com um botão que abre um endereço. `valor` já traz os dois por extenso, para onde não há botão. */
  link?: { texto: string; nome: string; url: string };
};
/** O que a IA faz por um bloco. O servidor chama a Anthropic; a tela chama o servidor. */
export type Ia = {
  escolher: (p: { pergunta: string; resposta: string; caminhos: Caminho[] }) => Promise<string | null>;
  conversar: (p: { objetivo: string; caminhos: Caminho[]; dados: Record<string, string>; jaDisse: string }) => Promise<{ resposta: string; saida: string | null; resumo: string }>;
};
export type Andamento = {
  estado: Estado; passos: Passo[];
  /** Os blocos por onde passou, na ordem. A tela acende cada um. */
  trilha: string[];
  passar: string | null; resumo: string; esperaMin: number;
  /** Por que não respondeu nada. */
  calado: string | null;
  /** A IA falhou: a conversa seguiu sem ela, e quem administra precisa saber. */
  erroDaIa: unknown;
  falasDaIa: number;
};

const EMAIL = /[^\s@<>(),;]+@[^\s@<>(),;]+\.[a-z]{2,}/i;
const soNome = (t: string) => t.trim().replace(/^(oi|ol[aá])[,!.\s]+/i, "").replace(/^(o\s+)?(meu nome [eé]|me chamo|pode me chamar de|aqui [eé]( [oa])?|(eu )?sou( [oa])?)\s+/i, "").replace(/[.!]+$/, "").trim().slice(0, 80);
/** O WhatsApp corta o nome: até 3 opções são botões, de 20 letras; mais que isso é uma lista, de 24. No Instagram são sempre 20. */
export const letrasDoBotao = (quantos: number, canal: Canal = "whatsapp") => (quantos <= 3 || canal === "instagram" ? 20 : 24);
export const nomeDoBotao = (nome: string, quantos: number, canal: Canal = "whatsapp") => nome.trim().slice(0, letrasDoBotao(quantos, canal)).trim();
const comOpcoes = (b: Bloco) => {
  const nomes = b.caminhos.map((c) => c.nome.trim()).filter(Boolean);
  return b.opcoes && nomes.length ? `${b.texto.trim()}\n\n${b.caminhos.map((c, i) => `${i + 1}. ${c.nome.trim()}`).join("\n")}` : b.texto;
};

/** Sem gastar IA: o número da opção ou o nome exato do caminho. Sem IA nenhuma, também as palavras. */
function caminhoPorTexto(b: Bloco, texto: string, palavras: boolean, canal: Canal): Caminho | null {
  const t = normalizar(texto).trim();
  const numero = /^(?:opcao |numero |a |o )?(\d)$/.exec(t)?.[1];
  if (numero && b.opcoes) return b.caminhos[Number(numero) - 1] ?? null;
  const exato = b.caminhos.find((c) => t && normalizar(c.nome).trim() === t);
  // O toque no botão volta com o nome cortado.
  const tocado = exato ?? (b.opcoes ? b.caminhos.find((c) => t && normalizar(nomeDoBotao(c.nome, b.caminhos.length, canal)).trim() === t) : undefined);
  return tocado ?? (palavras ? b.caminhos.find((c) => contemPalavra(texto, `${c.nome},${c.quando}`)) ?? null : null);
}

/** Este texto serve de resposta ao bloco em que a conversa está? Pergunta aberta e IA aceitam qualquer um. */
export const respondeA = (b: Bloco, texto: string, canal: Canal) => b.tipo !== "pergunta" || !b.caminhos.length || !!caminhoPorTexto(b, texto, true, canal);

/**
 * Quem só comentou ainda não abriu conversa: o Instagram aceita UMA mensagem, de texto, até a pessoa
 * responder. Junta o que o fluxo diria e deixa de fora arquivos e pausas.
 */
export function numaMensagemSo(passos: Passo[]): Passo[] {
  const textos = passos.filter((p) => p.tipo === "texto"), ultimo = textos.at(-1);
  if (!ultimo) return passos.filter((p) => p.tipo !== "arquivo" && p.tipo !== "espera");
  const antes = textos.slice(0, -1).map((p) => p.valor), junto = (t: string) => [...antes, t].join("\n\n");
  const unica: Passo = { ...ultimo, valor: junto(ultimo.valor), botoes: ultimo.botoes && { ...ultimo.botoes, texto: junto(ultimo.botoes.texto) }, link: ultimo.link && { ...ultimo.link, texto: junto(ultimo.link.texto) } };
  return passos.flatMap((p) => (p === ultimo ? [unica] : p.tipo === "texto" || p.tipo === "arquivo" || p.tipo === "espera" ? [] : [p]));
}

export async function andar(c: Config, s: Situacao, antes: Estado, entrada: Entrada, ia: Ia | null): Promise<Andamento> {
  const r: Andamento = { estado: { ...antes, dados: { ...antes.dados } }, passos: [], trilha: [], passar: null, resumo: "", esperaMin: 0, calado: null, erroDaIa: null, falasDaIa: 0 };
  const e = r.estado, f = c.fluxo, canal = canalDo(f);
  const texto = entrada.tipo === "mensagem" ? entrada.texto.trim() : "";
  const dizer = (bloco: string, t: string) => { const x = preencher(t, { ...s, fuso: c.fuso, dados: e.dados }); if (x) r.passos.push({ bloco, tipo: "texto", valor: x }); };
  const trocar = (t: string) => preencher(t, { ...s, fuso: c.fuso, dados: e.dados });
  const mandar = (b: Bloco) => {
    for (const p of b.partes.filter(temConteudo)) {
      if (p.tipo === "texto") dizer(b.id, p.texto);
      else if (p.tipo === "espera") r.passos.push({ bloco: b.id, tipo: "espera", valor: String(p.segundos) });
      else if (p.tipo === "link") { const texto = trocar(p.texto), nome = nomeDoLink(p); r.passos.push({ bloco: b.id, tipo: "texto", valor: [texto, `${nome}: ${p.caminho}`].filter(Boolean).join("\n\n"), link: { texto, nome, url: p.caminho } }); }
      else r.passos.push({ bloco: b.id, tipo: "arquivo", valor: p.tipo === "audio" ? "" : trocar(p.texto), arquivo: { tipo: p.tipo, caminho: p.caminho, nome: p.nome } });
    }
  };
  const perguntar = (b: Bloco, antes = "") => {
    dizer(b.id, `${antes}${comOpcoes(b)}`);
    const nomes = b.opcoes ? b.caminhos.map((k) => trocar(k.nome)).filter(Boolean) : [], ultimo = r.passos.at(-1);
    if (nomes.length && ultimo?.tipo === "texto") ultimo.botoes = { texto: trocar(`${antes}${b.texto}`), nomes };
  };
  const calar = (motivo: string) => { r.calado = motivo; return r; };
  const terminar = () => {
    // O lembrete de "não respondeu" acabou: a pergunta segue de pé, e a pessoa ainda pode responder a ela.
    if (entrada.tipo === "prazo" && !r.passar) Object.assign(e, { bloco: antes.bloco, erros: 0 });
    else Object.assign(e, { bloco: null, erros: 0, terminouEm: s.agora });
    return r;
  };
  const passar = (motivo: string, bloco = "", t = "") => {
    // A IA já se despediu ao passar a conversa: o aviso padrão diria a mesma coisa de novo.
    if (t.trim() || f.blocos.find((b) => b.id === r.passos.at(-1)?.bloco)?.tipo !== "ia") dizer(bloco, t.trim() || c.equipe.texto);
    r.passar = motivo;
    r.resumo = [r.resumo, ...Object.entries(e.dados).map(([k, v]) => `${k === "nome" ? "Nome" : k === "email" ? "E-mail" : k}: ${v}`)].filter(Boolean).join("\n");
    return terminar();
  };
  const jaDisse = () => r.passos.filter((p) => p.tipo === "texto").map((p) => p.valor).join("\n\n");

  if (s.comEquipe) return calar("A conversa está com a equipe.");
  if (c.publico === "leads" && !s.lead) return calar("Só leads são atendidos, e este contato já passou dessa fase.");
  if (s.automaticasHoje >= MAXIMO_POR_DIA) { r.passar = "Conversa longa demais para o atendimento automático."; return terminar(); }
  if (texto && contemPalavra(texto, c.equipe.palavras)) return passar("Pediu para falar com uma pessoa.");

  /** Deixa a IA conversar neste bloco. Devolve a saída, ou nulo se a conversa continua nele. */
  const conversar = async (b: Bloco): Promise<string | null> => {
    if (!ia) return "nao_sabe";
    if (s.respostasDaIaHoje + r.falasDaIa >= c.ia.limite) return "nao_sabe";
    try {
      const x = await ia.conversar({ objetivo: b.texto, caminhos: b.caminhos, dados: e.dados, jaDisse: jaDisse() });
      r.falasDaIa += 1;
      if (x.resumo) r.resumo = x.resumo;
      const saida = x.saida && (x.saida === "nao_sabe" || b.caminhos.some((k) => k.id === x.saida)) ? x.saida : null;
      if (x.resposta) r.passos.push({ bloco: b.id, tipo: "texto", valor: x.resposta });
      return saida;
    } catch (erro) { r.erroDaIa = erro; return "nao_sabe"; }
  };
  /** Para onde vai quem saiu de `b` por `saida`. Seta que falta: a conversa acaba, ou a equipe assume se ninguém a atendeu. */
  const sair = (b: Bloco, saida: string): string | null => {
    const para = destino(f, b.id, saida);
    e.erros = 0;
    if (para) return para;
    if (saida === "nao_sabe") passar(r.erroDaIa ? "A IA não conseguiu responder." : "A IA não soube responder.", b.id);
    else terminar();
    return null;
  };

  // ---------- de onde continua ----------
  const parado = e.bloco ? f.blocos.find((b) => b.id === e.bloco) : undefined;
  let id: string | null;
  if (!parado) {
    if (entrada.tipo === "prazo") return calar("Não havia ninguém esperando.");
    if (e.terminouEm && !(f.gatilho && pediuDeProposito(f.gatilho)) && s.agora.getTime() - e.terminouEm.getTime() < c.recomecar_horas * 3_600_000) return calar("O fluxo já terminou. A conversa espera a equipe.");
    Object.assign(e, { bloco: null, erros: 0, dados: {}, terminouEm: null });
    r.trilha.push("inicio");
    const publicas = f.gatilho?.tipo === "comentario" ? f.gatilho.respostas.filter((x) => x.trim()) : [];
    if (publicas.length) r.passos.push({ bloco: "inicio", tipo: "publico", valor: trocar(publicas[Math.floor(Math.random() * publicas.length)]) });
    id = destino(f, "inicio", "seguir");
    // Responder só em público também é um fluxo.
    if (!id) return publicas.length ? terminar() : calar("O início não está ligado a nenhum bloco.");
  } else {
    r.trilha.push(parado.id);
    let saida: string | null;
    if (entrada.tipo === "prazo") saida = "sem_resposta";
    else if (parado.tipo === "ia") {
      saida = await conversar(parado);
      if (!saida) { r.esperaMin = parado.espera; return r; }
    } else {
      let caminho = texto ? caminhoPorTexto(parado, texto, !ia, canal) : null;
      if (!caminho && texto && ia && parado.caminhos.length) {
        try {
          const escolhido = await ia.escolher({ pergunta: comOpcoes(parado), resposta: texto, caminhos: parado.caminhos });
          caminho = parado.caminhos.find((k) => k.id === escolhido) ?? null;
        } catch (erro) { r.erroDaIa = erro; caminho = caminhoPorTexto(parado, texto, true, canal); }
      }
      const email = parado.guardar === "email" ? EMAIL.exec(texto)?.[0] ?? null : null;
      const entendeu = parado.caminhos.length ? !!caminho : parado.guardar !== "email" || !!email;
      // Ninguém ligou "Qualquer outra resposta": pergunta de novo uma vez, e depois chama alguém.
      if (!entendeu && !(parado.caminhos.length && destino(f, parado.id, "outra"))) {
        if (e.erros >= 1) return passar("Não entendi a resposta a uma pergunta do fluxo.", parado.id);
        e.erros += 1;
        perguntar(parado, "Não entendi. ");
        r.esperaMin = parado.espera;
        return r;
      }
      if (parado.guardar) {
        const valor = parado.guardar === "nome" ? soNome(texto) : email ?? caminho?.nome.trim() ?? texto.slice(0, 500);
        if (valor) e.dados[parado.guardar] = valor;
        else if (!texto) e.dados[parado.guardar] = "Mandou áudio ou arquivo";
        if (valor && (parado.guardar === "nome" || parado.guardar === "email")) r.passos.push({ bloco: parado.id, tipo: parado.guardar, valor });
      }
      saida = caminho?.id ?? "outra";
    }
    id = sair(parado, saida);
  }

  // ---------- bloco a bloco, até alguém precisar responder ----------
  for (let n = 0; id; n++) {
    const b = f.blocos.find((x) => x.id === id);
    if (!b) return terminar();
    // Setas em círculo sem nenhuma pergunta no meio girariam para sempre.
    if (n >= 30) return passar("O fluxo ficou dando voltas.", b.id);
    r.trilha.push(b.id);
    if (b.tipo === "equipe") return passar("O fluxo chamou a equipe.", b.id, b.texto);
    if (b.tipo === "pergunta") {
      mandar(b);
      perguntar(b);
      Object.assign(e, { bloco: b.id, erros: 0 });
      r.esperaMin = b.espera;
      return r;
    }
    let saida = "seguir";
    if (b.tipo === "mensagem") mandar(b);
    else if (b.tipo === "acao") { const valor = b.acao === "responsavel" || b.acao === "negocio" ? b.valor : preencher(b.valor, { ...s, fuso: c.fuso, dados: e.dados }); if (valor) r.passos.push({ bloco: b.id, tipo: b.acao, valor }); }
    else if (b.tipo === "condicao") saida = (b.condicao === "aberto" ? estaAberto(c, s.agora) : b.condicao === "lead" ? s.lead : b.condicao === "segue" ? s.segue === true : s.primeira) ? "sim" : "nao";
    else {
      const x = await conversar(b);
      if (!x) { Object.assign(e, { bloco: b.id, erros: 0 }); r.esperaMin = b.espera; return r; }
      saida = x;
    }
    id = sair(b, saida);
  }
  return r;
}

// ---------- conferir ----------
/** Num fluxo que começa por comentário: os blocos que rodam antes da primeira resposta, e os de quem nunca respondeu. */
function antesDaResposta(f: Fluxo): { cedo: Set<string>; tarde: Set<string> } {
  const cedo = new Set<string>(), tarde = new Set<string>();
  if (!vemDeComentario(f.gatilho)) return { cedo, tarde };
  const primeiro = destino(f, "inicio", "seguir");
  if (primeiro) cedo.add(primeiro);
  for (const id of cedo) {
    const b = f.blocos.find((x) => x.id === id);
    if (!b) continue;
    const espera = b.tipo === "pergunta" || b.tipo === "ia";
    for (const s of saidasDe(b)) { const para = destino(f, id, s.id); if (para && (!espera || s.id === "sem_resposta")) (espera ? tarde : cedo).add(para); }
  }
  return { cedo, tarde };
}
const ehArquivo = (p: Parte) => p.tipo === "imagem" || p.tipo === "video" || p.tipo === "audio" || p.tipo === "arquivo";
/** O que falta para o fluxo funcionar. `bloqueia`: não dá para ligar assim. */
export function problemas(c: Config, ia: boolean | "sem_plano"): { bloco: string; texto: string; bloqueia?: boolean }[] {
  const { blocos, ligacoes, gatilho } = c.fluxo, canal = canalDo(c.fluxo), { cedo, tarde } = antesDaResposta(c.fluxo);
  const lista: { bloco: string; texto: string; bloqueia?: boolean }[] = [];
  const alcancados = new Set(["inicio"]);
  for (const id of alcancados) for (const l of ligacoes) if (l.de === id) alcancados.add(l.para);
  for (const b of blocos) {
    const diz = (texto: string, bloqueia?: boolean) => lista.push({ bloco: b.id, texto, bloqueia });
    if (b.tipo === "inicio") { const soEmPublico = gatilho?.tipo === "comentario" && gatilho.respostas.some((x) => x.trim()); if (!destino(c.fluxo, "inicio", "seguir") && !soEmPublico) diz("Ligue o início ao primeiro bloco.", true); continue; }
    if (!alcancados.has(b.id)) { diz("Nenhuma seta chega aqui."); continue; }
    if (b.partes.some((p) => p.tipo === "link" && !temConteudo(p))) diz("Falta o endereço do link.");
    else if (b.tipo === "pergunta" ? !b.texto.trim() : b.tipo === "mensagem" && !b.partes.some((p) => p.tipo !== "espera" && temConteudo(p))) diz(b.tipo === "pergunta" ? "Escreva a pergunta." : "Escreva a mensagem.");
    else if (b.partes.some((p) => p.tipo !== "texto" && !temConteudo(p))) diz("Falta enviar um arquivo.");
    if (cedo.has(b.id) && b.partes.some((p) => ehArquivo(p) && temConteudo(p))) diz("Quem comentou só recebe texto até responder. Ponha uma pergunta com botão antes do arquivo.");
    if (cedo.has(b.id) && b.tipo === "condicao" && b.condicao === "segue") diz("O Instagram só diz quem segue depois que a pessoa responde no direct. Ponha uma pergunta antes.");
    if (tarde.has(b.id) && (b.tipo === "mensagem" || b.tipo === "pergunta" || b.tipo === "ia")) diz("Não chega a quem só comentou: sem resposta ao primeiro direct, o Instagram não deixa mandar outro.");
    if (b.tipo === "acao" && !b.valor.trim()) diz(b.acao === "tag" ? "Escreva o nome da tag." : b.acao === "tarefa" ? "Escreva a tarefa." : b.acao === "negocio" ? "Escolha a etapa do funil." : "Escolha a pessoa.");
    if (b.caminhos.some((k) => !k.nome.trim())) diz(b.opcoes ? "Há um botão sem nome." : "Há um caminho sem nome.");
    if (b.tipo === "pergunta" && b.opcoes) {
      const nomes = b.caminhos.map((k) => normalizar(nomeDoBotao(k.nome, b.caminhos.length, canal))).filter((n) => n.trim());
      if (new Set(nomes).size < nomes.length) diz("Dois botões começam com o mesmo nome.");
    }
    if (b.tipo === "condicao" && !saidasDe(b).some((x) => destino(c.fluxo, b.id, x.id))) diz("Nenhum dos dois lados leva a outro bloco.");
    if (b.tipo === "ia" && ia !== true) diz(ia ? "A IA não está no plano da sua empresa." : "Falta a chave da IA, em Ajustes.");
    else if (b.tipo === "ia" && !c.ia.sobre.trim()) diz("Conte à IA sobre a empresa, em Ajustes.");
    for (const s of saidasDe(b)) if ((b.caminhos.some((k) => k.id === s.id) || (b.tipo === "pergunta" && !b.caminhos.length && s.id === "outra")) && !destino(c.fluxo, b.id, s.id)) diz(`“${s.nome}” não leva a lugar nenhum.`);
  }
  return lista;
}

// ---------- posição ----------
export const LARGURA = 272;
export function alturaDe(b: Bloco): number {
  const linhas = (t: string, maximo: number) => Math.min(maximo, t.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 32)), 0));
  const partes = b.partes.reduce((n, p) => n + (p.tipo === "texto" ? linhas(p.texto, 4) * 20 + 16 : p.tipo === "imagem" && p.caminho ? 112 + (p.texto ? 36 : 0) : p.tipo === "link" && p.texto ? linhas(p.texto, 3) * 20 + 48 : 36) + 6, 0);
  const saidas = saidasDe(b);
  return 52 + partes + (b.tipo === "mensagem" ? 0 : linhas(b.texto.trim(), 4) * 20 + 16) + 12 + (saidas.length === 1 && !saidas[0].nome ? 0 : saidas.length * 32 + 8);
}
/** Da esquerda para a direita, cada bloco depois de todos os que chegam nele. O que está solto vai embaixo. */
export function organizar(f: Fluxo): Fluxo {
  const porId = new Map(f.blocos.map((b) => [b.id, b]));
  const destinos = (id: string) => { const b = porId.get(id); return b ? saidasDe(b).map((s) => destino(f, id, s.id)).filter((x): x is string => !!x) : []; };
  // Ordem em que ninguém vem antes de quem o chama. Seta que volta (um laço) não conta.
  const ordem: string[] = [], aberto = new Set<string>(), volta = new Set<string>();
  const visitar = (id: string) => {
    aberto.add(id);
    for (const d of [...destinos(id)].reverse()) { if (ordem.includes(d)) continue; if (aberto.has(d)) volta.add(`${id}>${d}`); else visitar(d); }
    ordem.unshift(id);
  };
  visitar("inicio");
  const coluna = new Map<string, number>([["inicio", 0]]);
  for (const id of ordem) for (const d of destinos(id)) if (!volta.has(`${id}>${d}`)) coluna.set(d, Math.max(coluna.get(d) ?? 0, (coluna.get(id) ?? 0) + 1));
  const altura = new Map<number, number>();
  for (const id of ordem) { const b = porId.get(id); if (b) altura.set(coluna.get(id)!, (altura.get(coluna.get(id)!) ?? -40) + alturaDe(b) + 40); }
  const maior = Math.max(...altura.values());
  const y = new Map([...altura].map(([c, h]) => [c, (maior - h) / 2]));
  let soltoX = 0;
  const posicao = new Map(ordem.map((id) => {
    const c = coluna.get(id)!, b = porId.get(id), aqui = y.get(c)!;
    if (b) y.set(c, aqui + alturaDe(b) + 40);
    return [id, { x: c * (LARGURA + 96), y: Math.round(aqui) }];
  }));
  return { ...f, blocos: f.blocos.map((b) => ({ ...b, ...(posicao.get(b.id) ?? { x: (soltoX++) * (LARGURA + 40), y: Math.round(maior) + 80 }) })) };
}

// ---------- modelos ----------
export const montar = (blocos: Bloco[], setas: string, gatilho?: Gatilho): Fluxo => organizar({
  ...(gatilho ? { gatilho } : {}),
  blocos: [novoBloco("inicio", "inicio"), ...blocos],
  ligacoes: setas.trim().split(/\s*\n\s*/).filter(Boolean).map((l) => { const [de, saida, para] = l.split(" "); return { de, saida, para }; }),
});
export const MODELOS: { id: string; nome: string; descricao: string; fluxo: Fluxo }[] = [
  {
    id: "triagem", nome: "Triagem", descricao: "Pergunta o que a pessoa quer, separa quem vai comprar de quem já é cliente e chama a equipe.",
    fluxo: montar([
      novoBloco("pergunta", "motivo", { texto: "{saudacao}, {nome}! Aqui é da {empresa}. Como posso ajudar?", espera: 180, opcoes: true, caminhos: [
        { id: "comprar", nome: "Quero um orçamento", quando: "quer comprar, saber preço, contratar, valor, quanto custa" },
        { id: "cliente", nome: "Já sou cliente", quando: "tem dúvida, problema, reclamação ou pedido em andamento" },
      ] }),
      novoBloco("pergunta", "produto", { texto: "Que bom! O que você está procurando?", guardar: "O que procura" }),
      novoBloco("pergunta", "prazo", { texto: "E para quando você precisa?", guardar: "Para quando" }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Quer orçamento" }),
      novoBloco("equipe", "vendas", { texto: "Perfeito! Já passei tudo para a equipe, e alguém continua com você por aqui." }),
      novoBloco("pergunta", "ajuda", { texto: "Certo! Me conta em uma mensagem o que aconteceu.", guardar: "O que precisa" }),
      novoBloco("equipe", "suporte"),
      novoBloco("mensagem", "lembrete", { texto: "Ainda está por aí? Quando quiser continuar, é só escrever." }),
    ], `inicio seguir motivo
      motivo comprar produto
      motivo cliente ajuda
      motivo outra ajuda
      motivo sem_resposta lembrete
      produto outra prazo
      prazo outra marcar
      marcar seguir vendas
      ajuda outra suporte`),
  },
  {
    id: "ia", nome: "Conversa com IA", descricao: "A IA tira dúvidas com o que sabe da sua empresa e chama alguém quando a pessoa quer fechar.",
    fluxo: montar([
      novoBloco("ia", "conversa", { texto: "Cumprimente, tire dúvidas e descubra o que a pessoa procura, para quando e em que cidade.", espera: 180, caminhos: [
        { id: "comprar", nome: "Quer comprar", quando: "quer fechar, agendar ou receber um orçamento, e já disse o que procura" },
        { id: "cliente", nome: "Já é cliente", quando: "tem problema, reclamação ou pedido em andamento" },
      ] }),
      novoBloco("acao", "marcar", { acao: "tag", valor: "Quer comprar" }),
      novoBloco("equipe", "vendas", { texto: "Já chamei alguém da equipe para fechar com você por aqui." }),
      novoBloco("equipe", "suporte"),
      novoBloco("mensagem", "lembrete", { texto: "Ficou alguma dúvida? É só escrever por aqui." }),
    ], `inicio seguir conversa
      conversa comprar marcar
      marcar seguir vendas
      conversa cliente suporte
      conversa nao_sabe suporte
      conversa sem_resposta lembrete`),
  },
  {
    id: "fechado", nome: "Só fora do horário", descricao: "De dia a equipe responde. Quando está fechado, avisa e anota o recado.",
    fluxo: montar([
      novoBloco("condicao", "horario", { condicao: "aberto" }),
      novoBloco("pergunta", "recado", { texto: "{saudacao}, {nome}! Agora a {empresa} está fechada. Me conta o que você precisa, e respondemos assim que abrirmos.", guardar: "Recado" }),
      novoBloco("equipe", "anotar", { texto: "Anotado! Assim que abrirmos, alguém te responde por aqui." }),
    ], `inicio seguir horario
      horario nao recado
      recado outra anotar`),
  },
  { id: "vazio", nome: "Em branco", descricao: "Só o início. Você monta o resto.", fluxo: { blocos: [novoBloco("inicio", "inicio")], ligacoes: [] } },
];
