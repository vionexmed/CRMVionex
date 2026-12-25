/** Um olho no desenho: centro em % da caixa, raio em % da largura e quanto a pálpebra cobre, de 0 a 1. Sai de `infra/personagens/turma.py`. */
export type Olho = readonly [x: number, y: number, raio: number, palpebra: number];
type Personagem = { l: number; a: number; redonda?: boolean; /** Largura de cima dividida pela da base. */ topo?: number; normal: readonly Olho[]; susto: readonly Olho[] };

const TURMA = {
  bola: { l: 2.0, a: 2.0, redonda: true, normal: [[33, 35, 13.5, 0]], susto: [[33, 35, 15.5, 0], [67, 35, 15.5, 0]] },
  cubo: { l: 2.0, a: 2.0, normal: [[32, 38, 13.5, 0.4], [68, 38, 13.5, 0]], susto: [[32, 38, 15.5, 0], [68, 38, 15.5, 0]] },
  bola_ri: { l: 2.0, a: 2.0, redonda: true, normal: [], susto: [[33, 35, 15.5, 0], [67, 35, 15.5, 0]] },
  bola_assobia: { l: 2.0, a: 2.0, redonda: true, normal: [[33, 36, 13.5, 0], [67, 36, 13.5, 0]], susto: [[33, 36, 15.5, 0], [67, 36, 15.5, 0]] },
  cubo_lingua: { l: 2.0, a: 2.0, normal: [[68, 37, 13.5, 0]], susto: [[32, 37, 15.5, 0], [68, 37, 15.5, 0]] },
  cubo_dentao: { l: 2.0, a: 2.0, normal: [[32, 35, 13.5, 0], [68, 35, 13.5, 0]], susto: [[32, 35, 15.5, 0], [68, 35, 15.5, 0]] },
  gelatina_ri: { l: 2.0, a: 2.0, topo: 0.66, normal: [], susto: [[34.5, 37, 15.5, 0], [65.5, 37, 15.5, 0]] },
  gelatina_lingua: { l: 2.0, a: 2.0, topo: 0.66, normal: [[34.5, 37, 13.5, 0], [65.5, 37, 13.5, 0.3]], susto: [[34.5, 37, 15.5, 0], [65.5, 37, 15.5, 0]] },
  triangulo: { l: 2.02, a: 1.9, topo: 0.16, normal: [[35.6, 55.3, 12.4, 0], [64.4, 55.3, 12.4, 0]], susto: [[35.6, 55.3, 14.2, 0], [64.4, 55.3, 14.2, 0]] },
  gota: { l: 1.9, a: 2.3, redonda: true, normal: [[33.2, 54.3, 13.7, 0], [66.8, 54.3, 13.7, 0]], susto: [[33.2, 54.3, 15.7, 0], [66.8, 54.3, 15.7, 0]] },
  meia: { l: 2.5, a: 1.5, topo: 0.45, normal: [], susto: [[35.6, 44.7, 12, 0], [64.4, 44.7, 12, 0]] },
  losango: { l: 2.0, a: 2.0, redonda: true, normal: [[34.5, 42, 13, 0.34], [65.5, 42, 13, 0]], susto: [[34.5, 42, 14.9, 0], [65.5, 42, 14.9, 0]] },
  flor: { l: 2.1, a: 2.1, redonda: true, normal: [], susto: [[33.8, 39.5, 14.2, 0], [66.2, 39.5, 14.2, 0]] },
  pilula: { l: 3.0, a: 1.5, redonda: true, normal: [], susto: [[36, 36.7, 10, 0], [64, 36.7, 10, 0]] },
  gelatina: { l: 2.0, a: 2.0, topo: 0.66, normal: [[34.5, 37, 13.5, 0.42], [65.5, 37, 13.5, 0.42]], susto: [[34.5, 37, 15.5, 0], [65.5, 37, 15.5, 0]] },
  estrela: { l: 2.4, a: 2.3, redonda: true, normal: [[38.3, 46.5, 10, 0]], susto: [[38.3, 46.5, 11.5, 0], [61.7, 46.5, 11.5, 0]] },
  nuvem: { l: 2.9, a: 1.9, redonda: true, normal: [], susto: [[36.9, 46.8, 9.9, 0], [63.1, 46.8, 9.9, 0]] },
  oculos: { l: 1.8, a: 2.2, redonda: true, normal: [], susto: [[32.8, 31.8, 17.2, 0], [67.2, 31.8, 17.2, 0]] },
  presente: { l: 2.0, a: 2.4, normal: [[32.5, 55.8, 12.5, 0], [67.5, 55.8, 12.5, 0]], susto: [[32.5, 55.8, 14.4, 0], [67.5, 55.8, 14.4, 0]] },
  gato: { l: 2.2, a: 2.1, redonda: true, normal: [[31.8, 47.1, 12.7, 0.36], [68.2, 47.1, 12.7, 0.36]], susto: [[31.8, 47.1, 14.6, 0], [68.2, 47.1, 14.6, 0]] },
  robo: { l: 2.3, a: 2.4, normal: [[35.2, 49.2, 10.9, 0], [64.8, 49.2, 10.9, 0]], susto: [[35.2, 49.2, 12.5, 0], [64.8, 49.2, 12.5, 0]] },
  caneca: { l: 2.5, a: 1.9, normal: [], susto: [[26, 48.9, 12, 0], [52.4, 48.9, 12, 0]] },
  cacto: { l: 2.3, a: 2.5, normal: [[37.8, 40.4, 11.3, 0], [62.2, 40.4, 11.3, 0]], susto: [[37.8, 40.4, 13, 0], [62.2, 40.4, 13, 0]] },
  sapo: { l: 2.1, a: 2.0, redonda: true, normal: [[28.1, 24, 12.9, 0.22], [71.9, 24, 12.9, 0.22]], susto: [[28.1, 24, 14.8, 0], [71.9, 24, 14.8, 0]] },
  pato: { l: 2.0, a: 2.3, redonda: true, normal: [[33, 40.4, 13.5, 0], [67, 40.4, 13.5, 0]], susto: [[33, 40.4, 15.5, 0], [67, 40.4, 15.5, 0]] },
  urso: { l: 2.2, a: 2.1, redonda: true, normal: [[34.5, 40.5, 11.4, 0]], susto: [[34.5, 40.5, 13.1, 0], [65.5, 40.5, 13.1, 0]] },
  sorvete: { l: 1.9, a: 2.75, topo: 4, normal: [[35.8, 34.7, 12.1, 0], [64.2, 34.7, 12.1, 0]], susto: [[35.8, 34.7, 13.9, 0], [64.2, 34.7, 13.9, 0]] },
  abacate: { l: 1.9, a: 2.4, redonda: true, normal: [[35.8, 29.2, 12.1, 0.24], [64.2, 29.2, 12.1, 0.24]], susto: [[35.8, 29.2, 13.9, 0], [64.2, 29.2, 13.9, 0]] },
  rosquinha: { l: 2.2, a: 2.2, redonda: true, normal: [[35.9, 19.1, 11.4, 0], [64.1, 19.1, 11.4, 0]], susto: [[35.9, 19.1, 13.1, 0], [64.1, 19.1, 13.1, 0]] },
} satisfies Record<string, Personagem>;
export type Nome = keyof typeof TURMA;
export const PERSONAGENS: Record<Nome, Personagem> = TURMA;

export const arquivo = (nome: Nome, susto?: boolean) => `/personagens/${nome}${susto ? "-susto" : ""}.webp`;

/** Quem aparece quando a internet cai já tem de estar aqui: guardar a imagem é o que a mantém à mão. */
const guardadas: HTMLImageElement[] = [];
export function guardarTurma() {
  if (guardadas.length) return;
  for (const nome of [...DA_CASA.map(([primeira]) => primeira), ...ELENCO.internet]) { const img = new Image(); img.src = arquivo(nome); guardadas.push(img); }
}

/** Os três da casa, que estão em todo erro. Cada um tem várias caras, e a cada vez vem com uma. */
export const DA_CASA: Nome[][] = [["bola", "bola_ri", "bola_assobia"], ["cubo", "cubo_lingua", "cubo_dentao"], ["gelatina", "gelatina_ri", "gelatina_lingua"]];
/** Quem mais pode aparecer em cada erro. A cada vez sai um sorteio. */
export const ELENCO = {
  caiu: ["triangulo", "losango", "gota", "meia", "flor", "pilula", "estrela", "oculos"],
  endereco: ["triangulo", "losango", "gota", "meia", "oculos"],
  internet: ["nuvem", "robo"],
  versao: ["presente", "estrela", "robo"],
} satisfies Record<string, Nome[]>;
/** Um por vez, de visita. */
export const VISITAS: Nome[] = ["gato", "sapo", "pato", "urso", "robo", "caneca", "cacto", "sorvete", "abacate", "rosquinha"];
/** Os da falha pequena, um de cada vez. */
export const SOZINHOS: Nome[] = ["bola", "cubo", "gelatina", "triangulo", "bola_ri", "cubo_lingua", "gota", "gelatina_ri", "losango", "cubo_dentao", "flor", "bola_assobia", "meia", "gelatina_lingua"];

/** O que cada um responde quando alguém toca. */
export const FALAS: Record<Exclude<Nome, `${string}_${string}`>, string[]> = {
  bola: ["Não fui eu!", "Foi o estagiário.", "Rolou um probleminha."],
  cubo: ["Aham, sei.", "Você clicou onde?", "Eu vi, hein."],
  triangulo: ["Caí de bico.", "Tenho meu ponto.", "Olha a língua!"],
  gota: ["Foi a gota d'água.", "Sorria e acene.", "Vazei!"],
  meia: ["Cadê minha metade?", "Meia culpa minha.", "Kkkkk!"],
  losango: ["Sei bem o que você fez.", "Estou de olho.", "Hum, suspeito."],
  flor: ["Não posso rir.", "Segura, segura...", "Fiquei sem graça."],
  pilula: ["Kkkkk, caiu!", "Essa foi boa.", "De novo, de novo!"],
  gelatina: ["Acabei de deitar.", "Só cinco minutinhos.", "Precisa cutucar?"],
  estrela: ["Brilhei na queda.", "Relaxa, acontece.", "Nota dez no tombo."],
  nuvem: ["Zzz...", "Caí das nuvens.", "Me acorda quando voltar."],
  oculos: ["Fica na boa.", "Tudo sob controle.", "Caí com estilo."],
  presente: ["Surpresa!", "Tem novidade aqui.", "Abre logo!"],
  gato: ["Derrubei mesmo.", "Não me arrependo.", "Miau."],
  robo: ["Bip, bop.", "Calculando desculpa.", "Já tentou reiniciar?"],
  caneca: ["Pausa para o café?", "Derramei um pouco.", "Kkkkk!"],
  cacto: ["Cuidado, espeta!", "Quer um abraço?", "Ai!"],
  sapo: ["Engoli um bug.", "Pulei e caí.", "Croac!"],
  pato: ["Paguei o pato.", "Quem me chamou?", "Quack!"],
  urso: ["Vem cá, um abraço.", "Foi sem querer.", "Tropecei."],
  sorvete: ["Estou derretendo!", "Esfria a cabeça.", "Quem me largou aqui?"],
  abacate: ["Caí de maduro.", "Cuidado com o caroço.", "Sou saudável, viu?"],
  rosquinha: ["Quem me mordeu?", "Rolei até aqui.", "Zero é comigo."],
};
/** Quem foi jogado longe. */
export const NO_AR = ["Uhuuu!", "Eita!", "Aaaah!", "De novo!"];
