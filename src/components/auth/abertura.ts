import { saudacao } from "@/components/inicio/saudacao";

/**
 * O que a entrada diz a quem chega: o cumprimento da hora e uma frase, que muda a cada dia e a cada turno.
 * As frases servem a qualquer ramo e não prometem nada; as de data só aparecem no dia delas.
 */
const FRASES = {
  "Bom dia": [
    "Veja primeiro quem está esperando você.",
    "Café na mão, agenda do dia na tela.",
    "Comece por quem está mais perto de fechar.",
    "O que você resolver agora adianta o resto do dia.",
    "Seu dia já está organizado aqui dentro.",
  ],
  "Boa tarde": [
    "Ainda dá tempo de fechar mais uma.",
    "Um retorno agora pode virar venda hoje.",
    "Tem cliente esperando uma boa notícia sua.",
    "Continue de onde parou.",
    "Veja o que já andou e o que falta para hoje.",
  ],
  "Boa noite": [
    "Deixe o amanhã pronto em poucos minutos.",
    "Hora de ver o que o dia rendeu.",
    "Mais uma olhada e o dia está fechado.",
    "O que for anotado hoje não se perde amanhã.",
  ],
} as const;

export const TODAS_AS_FRASES: string[] = Object.values(FRASES).flat();

function fraseDaData(d: Date, turno: keyof typeof FRASES): string | null {
  const semana = d.getDay(), amanha = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  if (amanha.getDate() === 1) return "Último dia do mês. Ainda dá para bater a meta.";
  if (d.getDate() === 1) return "Mês novo, placar zerado.";
  if (semana === 0 || semana === 6) return "Fim de semana por aqui? Vai ser rápido.";
  if (semana === 1 && turno === "Bom dia") return "Boa semana! Veja o que ficou para hoje.";
  if (semana === 5 && turno === "Boa tarde") return "Sextou. Feche as pendências e aproveite.";
  return null;
}

export function aberturaDoAcesso(agora: Date, nome?: string | null) {
  // Madrugada ainda é a noite de ontem: a frase não troca à meia-noite.
  const dia = agora.getHours() < 5 ? new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1) : agora;
  const turno = saudacao(agora.getHours()), frases = FRASES[turno];
  const numero = Math.floor(Date.UTC(dia.getFullYear(), dia.getMonth(), dia.getDate()) / 86_400_000);
  return { titulo: nome ? `${turno}, ${nome}` : turno, frase: fraseDaData(dia, turno) ?? frases[numero % frases.length] };
}

const CHAVE = "vx-quem-entrou";
/** Antes de entrar não há como saber quem é. O aparelho guarda só o primeiro nome da última pessoa que entrou nele. */
export function lembrarQuemEntrou(nome: string | null | undefined) {
  const primeiro = nome?.trim().split(/\s+/)[0]?.slice(0, 24);
  try {
    // Cadastro sem nome vem com o e-mail no lugar, e e-mail não aparece para quem só abriu a página.
    if (primeiro && !primeiro.includes("@")) localStorage.setItem(CHAVE, primeiro);
    else localStorage.removeItem(CHAVE);
  } catch { /* Navegação privada: fica sem o nome. */ }
}
export function quemEntrou(): string | null {
  try { return localStorage.getItem(CHAVE); } catch { return null; }
}
