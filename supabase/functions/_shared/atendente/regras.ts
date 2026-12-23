/**
 * O atendente do WhatsApp: o que a empresa configura e o que ele decide fazer.
 *
 * Sem Deno, sem banco e sem relógio próprio: o servidor responde com isto e a tela de
 * Configurações testa com isto. São a mesma função, então o teste não mente.
 */

export type Dia = { aberto: boolean; de: string; ate: string };
export type AcaoDoMenu = "responder" | "ia" | "equipe";
export type OpcaoDoMenu = { titulo: string; acao: AcaoDoMenu; texto: string };
export type Config = {
  publico: "todos" | "leads";
  fuso: string;
  /** Domingo é o 0, como em `Date.getDay`. */
  horario: Dia[];
  boas_vindas: { ligado: boolean; texto: string; dias: number };
  fora_do_horario: { ligado: boolean; texto: string };
  menu: { ligado: boolean; texto: string; opcoes: OpcaoDoMenu[] };
  respostas: { ligado: boolean; itens: { palavras: string; texto: string }[] };
  ia: {
    ligado: boolean; quando: "sempre" | "fora_do_horario"; nome: string; tom: "cordial" | "direto" | "descontraido" | "formal";
    sobre: string; perguntas: { pergunta: string; resposta: string }[]; coletar: string[]; regras: string;
    modelo: "melhor" | "equilibrio" | "economico"; limite: number;
  };
  equipe: { palavras: string; texto: string; para: string; tarefa: boolean; tag: string; pausa_horas: number };
};
export type Modulo = "boas_vindas" | "fora_do_horario" | "menu" | "resposta" | "ia" | "equipe";

const util: Dia = { aberto: true, de: "08:00", ate: "18:00" };
export const CONFIG_PADRAO: Config = {
  publico: "todos",
  fuso: "America/Sao_Paulo",
  horario: [{ ...util, aberto: false }, { ...util }, { ...util }, { ...util }, { ...util }, { ...util }, { ...util, aberto: false, ate: "12:00" }],
  boas_vindas: { ligado: true, texto: "{saudacao}, {nome}! Aqui é da {empresa}. Recebemos sua mensagem e já vamos te atender.", dias: 7 },
  fora_do_horario: { ligado: false, texto: "Agora estamos fechados. Assim que abrirmos, alguém da equipe te responde por aqui." },
  menu: {
    ligado: false, texto: "Como podemos ajudar? Responda com o número:",
    opcoes: [{ titulo: "Quero um orçamento", acao: "equipe", texto: "" }, { titulo: "Já sou cliente", acao: "equipe", texto: "" }, { titulo: "Endereço e horário", acao: "responder", texto: "" }],
  },
  respostas: { ligado: false, itens: [] },
  ia: { ligado: false, quando: "sempre", nome: "", tom: "cordial", sobre: "", perguntas: [], coletar: [], regras: "", modelo: "melhor", limite: 15 },
  equipe: { palavras: "atendente, pessoa, humano, falar com alguém", texto: "Certo! Vou chamar alguém da equipe para continuar com você por aqui.", para: "responsavel", tarefa: true, tag: "", pausa_horas: 24 },
};

/** Ninguém recebe mais do que isto por dia sem uma pessoa entrar: dois robôs conversando não param sozinhos. */
export const MAXIMO_POR_DIA = 30;
export const LIMITES = { opcoes: 9, respostas: 50, perguntas: 60, coletar: 8 } as const;

const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const mesmoTipo = <T,>(padrao: T, v: unknown): T => (typeof v === typeof padrao && Array.isArray(v) === Array.isArray(padrao) ? v as T : padrao);
/** Cada campo com o tipo do modelo; o que vier torto do banco vira o padrão. */
const encaixar = <T extends object>(padrao: T, v: unknown): T => {
  const o = objeto(v);
  return Object.fromEntries(Object.entries(padrao).map(([k, p]) => [k, mesmoTipo(p, o[k])])) as T;
};
const lista = <T extends object>(padrao: T, v: unknown, maximo: number): T[] => (Array.isArray(v) ? v.slice(0, maximo).map((x) => encaixar(padrao, x)) : []);
const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v) || min));
const um = <T extends string>(v: T, opcoes: readonly T[]): T => (opcoes.includes(v) ? v : opcoes[0]);

export function lerConfig(gravado: unknown): Config {
  const g = objeto(gravado), p = CONFIG_PADRAO;
  const c = encaixar(p, g);
  const horario = Array.isArray(g.horario) && g.horario.length === 7 ? lista(util, g.horario, 7) : p.horario;
  const ia = encaixar(p.ia, g.ia), menu = encaixar(p.menu, g.menu), respostas = encaixar(p.respostas, g.respostas);
  const boas_vindas = encaixar(p.boas_vindas, g.boas_vindas), equipe = encaixar(p.equipe, g.equipe);
  return {
    publico: um(c.publico, ["todos", "leads"]), fuso: c.fuso, horario,
    boas_vindas: { ...boas_vindas, dias: entre(boas_vindas.dias, 1, 365) },
    fora_do_horario: encaixar(p.fora_do_horario, g.fora_do_horario),
    menu: { ...menu, opcoes: lista<OpcaoDoMenu>({ titulo: "", acao: "responder", texto: "" }, menu.opcoes, LIMITES.opcoes).map((o) => ({ ...o, acao: um(o.acao, ["responder", "ia", "equipe"]) })) },
    respostas: { ...respostas, itens: lista({ palavras: "", texto: "" }, respostas.itens, LIMITES.respostas) },
    ia: {
      ...ia, quando: um(ia.quando, ["sempre", "fora_do_horario"]), tom: um(ia.tom, ["cordial", "direto", "descontraido", "formal"]),
      modelo: um(ia.modelo, ["melhor", "equilibrio", "economico"]), limite: entre(ia.limite, 1, MAXIMO_POR_DIA),
      perguntas: lista({ pergunta: "", resposta: "" }, ia.perguntas, LIMITES.perguntas),
      coletar: ia.coletar.filter((x) => typeof x === "string").slice(0, LIMITES.coletar),
    },
    equipe: { ...equipe, pausa_horas: entre(equipe.pausa_horas, 1, 720) },
  };
}

// ---------- horário ----------
/** Dia da semana e minutos desde a meia-noite, no relógio da empresa. */
export function relogio(agora: Date, fuso: string): { dia: number; minutos: number } {
  const ler = (timeZone: string) => new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(agora);
  let partes: Intl.DateTimeFormatPart[];
  try { partes = ler(fuso); } catch { partes = ler(CONFIG_PADRAO.fuso); }
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return { dia: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p("weekday")), minutos: Number(p("hour")) * 60 + Number(p("minute")) };
}
const emMinutos = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + (b || 0); };

export function estaAberto(c: Pick<Config, "horario" | "fuso">, agora: Date): boolean {
  const { dia, minutos } = relogio(agora, c.fuso);
  const vale = (d: number, m: number) => {
    const h = c.horario[d];
    if (!h?.aberto) return false;
    const de = emMinutos(h.de), ate = emMinutos(h.ate);
    // "18:00 às 02:00" atravessa a meia-noite; "00:00 às 00:00" é o dia inteiro.
    return m >= de && m < (ate <= de ? ate + 1440 : ate);
  };
  return vale(dia, minutos) || vale((dia + 6) % 7, minutos + 1440);
}

// ---------- texto ----------
const normalizar = (t: string) => ` ${t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
/** Alguma das palavras, separadas por vírgula, aparece inteira no texto? "pessoa" não casa com "pessoal". */
export const contemPalavra = (texto: string, palavras: string) => {
  const t = normalizar(texto);
  return palavras.split(/[,;\n]/).map(normalizar).some((p) => p.trim() !== "" && t.includes(p));
};
const SAUDACOES = new Set("oi oie oii ola opa hey hello hi alo bom boa dia tarde noite tudo bem td blz beleza como vai e ai eai voce vc esta ta por favor pfv gente pessoal".split(" "));
/** "Oi, bom dia, tudo bem?" ainda não disse o que quer. */
export const soSaudacao = (texto: string) => normalizar(texto).trim().split(" ").every((p) => SAUDACOES.has(p));

export const VARIAVEIS = ["nome", "empresa", "saudacao"] as const;
export function preencher(texto: string, v: { nome: string; empresa: string; agora: Date; fuso: string }): string {
  const h = relogio(v.agora, v.fuso).minutos / 60;
  const valores: Record<string, string> = { nome: v.nome, empresa: v.empresa, saudacao: h < 5 || h >= 18 ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde" };
  // Sem o nome, "Olá, {nome}!" vira "Olá!", e não "Olá, !".
  return texto.replace(/(,?[ \t]*)\{(nome|empresa|saudacao)\}/g, (_t, antes: string, k: string) => (valores[k] ? antes + valores[k] : "")).trim();
}
/** O primeiro nome, se for nome: o contato criado sem perfil se chama "WhatsApp +55…". */
export const primeiroNome = (nome: string | null | undefined) => { const n = (nome ?? "").trim().split(/\s+/)[0] ?? ""; return /\d|^whatsapp$/i.test(n) ? "" : n; };

export const textoDoMenu = (menu: Config["menu"]) =>
  [menu.texto.trim(), menu.opcoes.filter((o) => o.titulo.trim()).map((o, i) => `${i + 1}. ${o.titulo.trim()}`).join("\n")].filter(Boolean).join("\n\n");

function opcaoEscolhida(menu: Config["menu"], texto: string): OpcaoDoMenu | null {
  const opcoes = menu.opcoes.filter((o) => o.titulo.trim());
  const t = normalizar(texto).trim();
  const numero = /^(?:opcao |numero |a |o )?(\d)$/.exec(t)?.[1];
  if (numero) return opcoes[Number(numero) - 1] ?? null;
  return t.length > 2 ? opcoes.find((o) => { const n = normalizar(o.titulo).trim(); return n === t || (t.length > 4 && n.includes(t)); }) ?? null : null;
}

// ---------- a decisão ----------
export type Situacao = {
  /** Tudo o que a pessoa escreveu desde a última resposta. Vazio: mandou só áudio, imagem ou figurinha. */
  texto: string;
  agora: Date;
  nome: string;
  empresa: string;
  /** Dias desde a mensagem anterior da conversa. Nulo: é a primeira. */
  diasParada: number | null;
  comEquipe: boolean;
  lead: boolean;
  menuAberto: boolean;
  errosDeMenu: number;
  avisadoEm: Date | null;
  automaticasHoje: number;
  respostasDaIaHoje: number;
  /** Há chave da IA cadastrada. */
  iaDisponivel: boolean;
};
export type Decisao = {
  /** O que sai já, numa mensagem só. */
  texto: string | null;
  modulos: Modulo[];
  /** Pergunte à IA. `instrucao` vem da opção de menu que a chamou. */
  ia: { instrucao: string } | null;
  /** A conversa vai para a equipe, e por quê. */
  passar: string | null;
  menuAberto: boolean;
  errosDeMenu: number;
  avisou: boolean;
  /** Por que não respondeu nada. Só a tela de teste mostra. */
  calado: string | null;
};

export function decidir(c: Config, s: Situacao): Decisao {
  const partes: { texto: string; modulo: Modulo }[] = [];
  const d: Decisao = { texto: null, modulos: [], ia: null, passar: null, menuAberto: false, errosDeMenu: 0, avisou: false, calado: null };
  const dizer = (modulo: Modulo, texto: string) => { const t = preencher(texto, { ...s, fuso: c.fuso }); if (t) partes.push({ modulo, texto: t }); };
  const passar = (motivo: string, texto = "") => { dizer("equipe", texto.trim() || c.equipe.texto); d.passar = motivo; };
  const abrirMenu = () => { dizer("menu", textoDoMenu(c.menu)); d.menuAberto = true; };
  const fim = () => {
    d.texto = partes.map((p) => p.texto).join("\n\n") || null;
    d.modulos = partes.map((p) => p.modulo);
    if (!d.texto && !d.ia && !d.passar && !d.calado) d.calado = "Nenhum módulo ligado responde a isto. A conversa espera a equipe.";
    return d;
  };

  if (s.comEquipe) { d.calado = "A conversa está com a equipe."; return d; }
  if (c.publico === "leads" && !s.lead) { d.calado = "Só leads são atendidos, e este contato já passou dessa fase."; return d; }
  if (s.automaticasHoje >= MAXIMO_POR_DIA) { d.passar = "Conversa longa demais para o atendimento automático."; return d; }

  if (contemPalavra(s.texto, c.equipe.palavras)) { passar("Pediu para falar com uma pessoa."); return fim(); }

  const aberto = estaAberto(c, s.agora);
  const nova = s.diasParada === null || s.diasParada >= c.boas_vindas.dias;
  const temMenu = c.menu.ligado && c.menu.opcoes.some((o) => o.titulo.trim());
  const temIa = c.ia.ligado && s.iaDisponivel && (c.ia.quando === "sempre" || !aberto);

  if (nova && c.boas_vindas.ligado) dizer("boas_vindas", c.boas_vindas.texto);
  if (!aberto && c.fora_do_horario.ligado && (!s.avisadoEm || s.agora.getTime() - s.avisadoEm.getTime() > 12 * 3_600_000)) {
    dizer("fora_do_horario", c.fora_do_horario.texto);
    d.avisou = true;
  }

  // Áudio, foto e documento: ninguém aqui abre arquivo. Melhor chamar alguém do que responder a esmo.
  if (!s.texto.trim()) {
    if (temIa || s.menuAberto) passar("Mandou áudio, imagem ou arquivo.");
    return fim();
  }

  const pronta = c.respostas.ligado ? c.respostas.itens.find((r) => r.texto.trim() && contemPalavra(s.texto, r.palavras)) : undefined;

  if (s.menuAberto && temMenu) {
    const opcao = opcaoEscolhida(c.menu, s.texto);
    if (opcao) {
      if (opcao.acao === "equipe") passar(`Escolheu “${opcao.titulo.trim()}” no menu.`, opcao.texto);
      else if (opcao.acao === "ia" && temIa) d.ia = { instrucao: `A pessoa escolheu “${opcao.titulo.trim()}” no menu. ${opcao.texto}`.trim() };
      else if (opcao.texto.trim()) dizer("resposta", opcao.texto);
      else passar(`Escolheu “${opcao.titulo.trim()}” no menu.`);
      return fim();
    }
  }
  if (pronta) { dizer("resposta", pronta.texto); return fim(); }

  const saudou = soSaudacao(s.texto);
  if (temMenu && (normalizar(s.texto).trim() === "menu" || (nova && (saudou || !temIa)))) { abrirMenu(); return fim(); }
  if (temIa && !(saudou && partes.some((p) => p.modulo === "boas_vindas"))) {
    if (s.respostasDaIaHoje >= c.ia.limite) passar("A IA chegou ao limite de respostas desta conversa.");
    else d.ia = { instrucao: "" };
    return fim();
  }
  if (s.menuAberto && temMenu) {
    if (s.errosDeMenu >= 1) passar("Não escolheu nenhuma opção do menu.");
    else { dizer("menu", "Não entendi. Responda só com o número da opção."); abrirMenu(); d.errosDeMenu = s.errosDeMenu + 1; }
  }
  return fim();
}

/** O módulo que assina a mensagem. Os três primeiros não resolvem nada: a conversa segue esperando alguém. */
export const SEM_RESPOSTA_AINDA: readonly string[] = ["equipe", "boas_vindas", "fora_do_horario"];
export const assinatura = (modulos: Modulo[]): Modulo =>
  modulos.includes("equipe") ? "equipe" : modulos.find((m) => !SEM_RESPOSTA_AINDA.includes(m)) ?? modulos[0] ?? "ia";

/** A equipe falou, assumiu ou recebeu a conversa há pouco: o atendente fica calado. */
export function estaComEquipe(p: { pausadoAte: string | null; liberadoEm: string | null; ultimaDaEquipe: string | null; pausaHoras: number; agora: number }): boolean {
  if (p.pausadoAte && Date.parse(p.pausadoAte) > p.agora) return true;
  if (!p.ultimaDaEquipe) return false;
  const falou = Date.parse(p.ultimaDaEquipe);
  return falou > (p.liberadoEm ? Date.parse(p.liberadoEm) : 0) && falou + p.pausaHoras * 3_600_000 > p.agora;
}
