import { LIMITES, novoBloco, saidasDe, type Bloco, type Fluxo, type TipoDeBloco } from "@/lib/atendente";

/** Cada mudança no quadro, sem React. Uma saída tem uma seta só; um bloco pode receber várias. */
export const novoId = () => crypto.randomUUID().slice(0, 8);

export function ligar(f: Fluxo, de: string, saida: string, para: string | null): Fluxo {
  const ligacoes = f.ligacoes.filter((l) => l.de !== de || l.saida !== saida);
  return { ...f, ligacoes: para && para !== de && para !== "inicio" ? [...ligacoes, { de, saida, para }] : ligacoes };
}

export function mudarBloco(f: Fluxo, id: string, m: Partial<Bloco>): Fluxo {
  const blocos = f.blocos.map((b) => (b.id === id ? { ...b, ...m } : b));
  const b = blocos.find((x) => x.id === id);
  const saidas = new Set(b ? saidasDe(b).map((s) => s.id) : []);
  // Caminho apagado leva a seta dele junto.
  return { blocos, ligacoes: f.ligacoes.filter((l) => l.de !== id || saidas.has(l.saida)) };
}

export function acrescentar(f: Fluxo, tipo: TipoDeBloco, id: string, em: { x: number; y: number }, de?: { bloco: string; saida: string }): Fluxo {
  if (f.blocos.length >= LIMITES.blocos) return f;
  const m: Partial<Bloco> = tipo === "pergunta" || tipo === "ia" ? { espera: 180, caminhos: [{ id: novoId(), nome: "", quando: "" }] } : {};
  const com = { ...f, blocos: [...f.blocos, novoBloco(tipo, id, { x: Math.round(em.x), y: Math.round(em.y), ...m })] };
  return de ? ligar(com, de.bloco, de.saida, id) : com;
}

export function remover(f: Fluxo, ids: readonly string[]): Fluxo {
  const fora = new Set(ids.filter((id) => id !== "inicio"));
  return { blocos: f.blocos.filter((b) => !fora.has(b.id)), ligacoes: f.ligacoes.filter((l) => !fora.has(l.de) && !fora.has(l.para)) };
}

export function duplicar(f: Fluxo, id: string, novo: string): Fluxo {
  const b = f.blocos.find((x) => x.id === id);
  if (!b || b.tipo === "inicio" || f.blocos.length >= LIMITES.blocos) return f;
  return { ...f, blocos: [...f.blocos, { ...b, id: novo, x: b.x + 40, y: b.y + 40, caminhos: b.caminhos.map((c) => ({ ...c })) }] };
}

/** A primeira saída sem seta de um bloco: é por ela que o próximo bloco entra. */
export function saidaLivre(f: Fluxo, id: string): string | null {
  const b = f.blocos.find((x) => x.id === id);
  return b ? saidasDe(b).find((s) => !f.ligacoes.some((l) => l.de === id && l.saida === s.id))?.id ?? null : null;
}
