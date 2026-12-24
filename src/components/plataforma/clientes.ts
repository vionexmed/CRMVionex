/** O que se lê de cada empresa cliente: o que falta no cadastro, quem precisa de contato e quem são elas juntas. */
import { DIAS_PARADA, situacaoDe, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarMesAno, formatarTempoRelativo } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";
import { PLATAFORMA } from "@/lib/plataforma";
import { SEM_NOME, SO_EU } from "@/lib/perfil-da-empresa";

const DIA = 86_400_000;

/** As perguntas das boas-vindas sem resposta. A logo não conta: há empresa que não tem. */
export function faltaNoCadastro({ nome, cadastro }: Pick<EmpresaCliente, "nome" | "cadastro">): string[] {
  if (!cadastro) return [];
  const p = cadastro.perfil;
  const perguntas: [string, unknown][] = [
    ["nome", nome.trim() && nome !== SEM_NOME], ["WhatsApp", p.whatsapp], ["ramo", p.ramo], ["tamanho da equipe", p.equipe],
    ["por onde os clientes chegam", p.canais.length], ["onde estão anotados", p.anotados], ["o que mais atrapalha", p.dor],
  ];
  return perguntas.filter(([, resposta]) => !resposta).map(([pergunta]) => pergunta);
}

/** Não respondeu nada. Sem o cadastro do banco, não se afirma. */
export const semCadastro = ({ cadastro }: Pick<EmpresaCliente, "cadastro">) =>
  !!cadastro && !cadastro.perfil.ramo && !cadastro.perfil.equipe && !cadastro.perfil.canais.length && !cadastro.perfil.anotados && !cadastro.perfil.dor;

export const nomeDaEquipe = (equipe: string) => (equipe === SO_EU ? "Uma pessoa" : equipe && `${equipe} pessoas`);
export const whatsappDe = ({ cadastro }: Pick<EmpresaCliente, "cadastro">) => (cadastro?.perfil.whatsapp ?? "").replace(/\D/g, "");

/** Por que vale chamar esta empresa agora. Um motivo só, o que mais pesa. */
export function motivoDeContato(e: EmpresaCliente, agora = Date.now()): { motivo: string; peso: number } | null {
  if (e.bloqueada) return null;
  const idade = (agora - Date.parse(e.criada_em)) / DIA;
  const parada = e.ultimo_acesso ? Math.floor((agora - Date.parse(e.ultimo_acesso)) / DIA) : null;
  const daIa = e.ia ? Math.max(e.usou_sugestoes / Math.max(1, e.limite_sugestoes), e.usou_agente / Math.max(1, e.limite_agente)) : 0;
  if (daIa >= 0.8) return { motivo: `Usou ${Math.min(100, Math.floor(daIa * 100))}% da IA deste mês`, peso: 5 };
  if (parada === null) return { motivo: "Criou a conta e nunca entrou", peso: 4 };
  if (semCadastro(e) && idade <= 30) return { motivo: `Criou a conta ${formatarTempoRelativo(e.criada_em)} e não preencheu o cadastro`, peso: 3 };
  // Depois de dois meses ninguém volta por causa de uma mensagem: a lista ficaria cheia de quem já foi.
  if (parada > DIAS_PARADA && parada <= 60) return { motivo: `Ninguém entra há ${parada} dias`, peso: 2 };
  if (!e.conexoes.length && idade >= 2 && idade <= 30) return { motivo: "Ainda não conectou nenhum canal", peso: 1 };
  return null;
}

export function quemPrecisaDeContato(empresas: EmpresaCliente[], agora = Date.now()) {
  return empresas
    .flatMap((empresa) => { const m = motivoDeContato(empresa, agora); return m ? [{ empresa, ...m }] : []; })
    .sort((a, b) => b.peso - a.peso || b.empresa.criada_em.localeCompare(a.empresa.criada_em));
}

export type MesDeCadastro = { chave: string; mes: string; nome: string; novas: number };
/** Empresas novas nos últimos `quantos` meses, com os meses vazios no lugar. */
export function novasPorMes(empresas: Pick<EmpresaCliente, "criada_em">[], quantos = 6, hoje = new Date()): MesDeCadastro[] {
  const chaveDe = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;
  const conta = new Map<string, number>();
  for (const e of empresas) { const c = chaveDe(new Date(e.criada_em)); conta.set(c, (conta.get(c) ?? 0) + 1); }
  return Array.from({ length: quantos }, (_, i) => {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - (quantos - 1 - i), 1);
    const nome = formatarMesAno(d);
    return { chave: chaveDe(d), mes: nome.slice(0, 3), nome, novas: conta.get(chaveDe(d)) ?? 0 };
  });
}

export const RECORTES = { ramo: "Ramo", origem: "De onde vieram", equipe: "Tamanho da equipe", canais: "Por onde vendem", anotados: "O que usavam antes", dor: "O que mais atrapalha" } as const;
export type Recorte = keyof typeof RECORTES;

/** Quantas empresas por resposta, da mais comum para a menos. Quem não respondeu não entra na conta. */
export function quemSao(empresas: EmpresaCliente[], recorte: Recorte): { nome: string; valor: number }[] {
  const conta = new Map<string, number>();
  for (const e of empresas) {
    const p = e.cadastro?.perfil;
    const respostas = recorte === "origem" ? [nomeDaOrigem(e.origem)] : recorte === "canais" ? p?.canais ?? [] : [recorte === "equipe" ? nomeDaEquipe(p?.equipe ?? "") : p?.[recorte] ?? ""];
    for (const r of respostas) if (r) conta.set(r, (conta.get(r) ?? 0) + 1);
  }
  return [...conta].map(([nome, valor]) => ({ nome, valor })).sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome));
}

export function contar(empresas: EmpresaCliente[], hoje = new Date()) {
  const n = { ativa: 0, parada: 0, bloqueada: 0, novas: 0, semCadastro: 0 };
  for (const e of empresas) {
    n[situacaoDe(e, hoje.getTime())]++;
    if (semCadastro(e)) n.semCadastro++;
    const c = new Date(e.criada_em);
    if (c.getMonth() === hoje.getMonth() && c.getFullYear() === hoje.getFullYear()) n.novas++;
  }
  return n;
}

/** Os caminhos para falar com a empresa. Com `pedir`, a mensagem já pede o que falta, com o endereço que reabre as perguntas. */
export function linksDeContato(e: EmpresaCliente, pedir = false): { whatsapp?: string; email?: string } {
  const numero = whatsappDe(e), nome = e.dono_nome?.trim().split(/\s+/)[0];
  const texto = `Oi${nome ? `, ${nome}` : ""}! Aqui é da ${PLATAFORMA}.` + (pedir ? ` Para o CRM ficar com a cara da sua empresa, falta contar um pouco sobre ela. Leva um minuto: ${window.location.origin}/setup` : "");
  return {
    whatsapp: numero ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : undefined,
    email: e.dono_email ? `mailto:${e.dono_email}${pedir ? `?subject=${encodeURIComponent("Falta contar um pouco da sua empresa")}&body=${encodeURIComponent(texto)}` : ""}` : undefined,
  };
}
