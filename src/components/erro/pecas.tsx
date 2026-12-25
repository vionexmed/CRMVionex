import type { ReactNode } from "react";
import { CalendarDays, Check, MessageCircle, Phone, Plus, WifiOff } from "@/components/icones";
import { Personagem } from "./Personagem";
import { DA_CASA, ELENCO, FALAS, PERSONAGENS, VISITAS, type Nome } from "./personagens";

/** Um pedaço do CRM que caiu. `redonda` rola; as outras tombam. */
export type Peca = {
  l: number; a: number; redonda?: boolean; topo?: number;
  /** De onde cai, de 0 a 1 na largura. Sem isto, espalhada. */
  onde?: number;
  /** Quem é, quando é da turma: segue o cursor, leva susto e responde ao toque. */
  quem?: Nome;
  desenho: ReactNode;
};
export type Motivo = keyof typeof ELENCO;

const CARTAO = "vx-peca-cartao rounded-xl bg-card text-left text-sm text-foreground";
const bolha = (texto: string, l: number, minha?: boolean): Peca => ({ l, a: 44, desenho: <span className={`flex h-full items-center justify-center rounded-2xl px-4 text-sm font-medium ${minha ? "bg-primary-fill text-primary-foreground" : "vx-peca-cartao bg-card"}`}>{texto}</span> });
const icone = (desenho: ReactNode, tom: 1 | 2 | 3, l = 60): Peca => ({ l, a: l, desenho: <span className="vx-peca-tom flex h-full items-center justify-center rounded-2xl" data-tom={tom}>{desenho}</span> });
const digito = (d: string, tom: 1 | 2 | 3, onde: number): Peca => ({ l: 104, a: 128, onde, desenho: <span className="vx-peca-tom vx-peca-digito flex h-full items-center justify-center rounded-3xl" data-tom={tom}>{d}</span> });
/** `alto` é o lado maior, para ninguém da turma parecer filhote do outro. */
export const pessoa = (nome: Nome, alto = 112): Peca => {
  const { l, a, redonda, topo } = PERSONAGENS[nome], k = alto / Math.max(l * 0.86, a);
  return { l: Math.round(l * k), a: Math.round(a * k), redonda, topo, quem: nome, desenho: <Personagem nome={nome} className="h-full w-full" /> };
};

const NEGOCIO: Peca = { l: 184, a: 76, desenho: <span className={`${CARTAO} flex h-full items-center justify-between gap-3 px-4`}><span><b className="block font-semibold">Venda nova</b><span className="text-muted-foreground">R$ 4.800</span></span><span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">AS</span></span> };
const GRAFICO: Peca = { l: 112, a: 88, desenho: <span className={`${CARTAO} vx-peca-grafico flex h-full items-end gap-2 p-3.5`}>{[42, 64, 52, 100].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span> };
const NOVO: Peca = { l: 104, a: 44, desenho: <span className={`${CARTAO} flex h-full items-center justify-center gap-2 font-semibold`}><Plus className="h-5 w-5 text-primary" />Novo</span> };
const FEITO: Peca = { l: 56, a: 56, redonda: true, desenho: <span className="flex h-full items-center justify-center rounded-full bg-success-fill text-success-foreground"><Check className="h-7 w-7" /></span> };
const CONVERSA = icone(<MessageCircle filled className="h-7 w-7" />, 2);
const TELEFONE = icone(<Phone filled className="h-7 w-7" />, 1);
const AGENDA: Peca = { l: 60, a: 60, desenho: <span className={`${CARTAO} flex h-full items-center justify-center text-primary`}><CalendarDays className="h-7 w-7" /></span> };
const ETIQUETA: Peca = { l: 116, a: 36, redonda: true, desenho: <span className="flex h-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">Cliente novo</span> };

const COISAS: Record<Motivo, Peca[]> = {
  caiu: [NEGOCIO, bolha("Oi! Tudo bem?", 148, true), CONVERSA, GRAFICO, FEITO, NOVO, TELEFONE, bolha("Fechado!", 112), ETIQUETA, AGENDA],
  endereco: [bolha("É por aqui?", 128, true), CONVERSA, bolha("Acho que não.", 136), FEITO, AGENDA, NOVO],
  internet: [icone(<WifiOff className="h-8 w-8" />, 2, 72), bolha("Alô?", 84, true), NEGOCIO, bolha("Tem alguém aí?", 148, true), TELEFONE, GRAFICO, NOVO, AGENDA],
  versao: [bolha("Tem novidade!", 144, true), NEGOCIO, GRAFICO, FEITO, CONVERSA, NOVO, AGENDA],
};

export function sortear<T>(lista: readonly T[]): T[] {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

/** Os três da casa, com uma cara sorteada, e a turma daquele erro. Entram dois deles para cada coisa, porque num lugar pequeno só cabem os primeiros. */
export function montarPecas(motivo: Motivo): Peca[] {
  // Sem internet só vem quem já estava guardado.
  const semRede = motivo === "internet", coisas = COISAS[motivo];
  const visita = semRede ? [] : sortear(VISITAS).filter((v) => v !== "rosquinha" && !(ELENCO[motivo] as Nome[]).includes(v)).slice(0, 1);
  const turma = [...sortear(DA_CASA).map((caras) => (semRede ? caras : sortear(caras))[0]), ...sortear(ELENCO[motivo] as Nome[]).slice(0, 3), ...visita].map((n) => pessoa(n));
  // No "404" o zero é um deles, no meio dos dois quatros.
  const inicio = motivo === "endereco" ? [digito("4", 1, 0.27), { ...pessoa("rosquinha", 128), onde: 0.5 }, digito("4", 2, 0.73)] : [];
  const resto: Peca[] = [];
  for (let i = 0; i < coisas.length; i++) resto.push(...turma.splice(0, i < 4 ? 2 : 0), coisas[i]);
  return [...inicio, ...resto];
}

export const falaDe = (nome: Nome) => { const f = FALAS[nome.split("_")[0] as keyof typeof FALAS]; return f[Math.floor(Math.random() * f.length)]; };
