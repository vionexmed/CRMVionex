import { estadoDoOrcamento, totaisDoOrcamento } from "@/lib/orcamento-calculo";
import { nomeDoContato } from "@/lib/contato-formato";
import { normalizarBusca } from "@/lib/formato";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";

/** Vence hoje ou amanhã: é o que pede ação já. */
export const DIAS_DE_AVISO = 1;

export type ValorPorMoeda = Record<string, number>;

export type ResumoDeOrcamentos = {
  emAberto: { quantidade: number; valor: ValorPorMoeda };
  aprovadoNoMes: { quantidade: number; valor: ValorPorMoeda };
  /** null quando ninguém decidiu ainda: 0% seria mentira, não há base. */
  taxaDeAprovacao: number | null;
  decididos: number;
  /** Enviados no mês corrente, contados por `enviado_em` (a intenção de rascunho não entra). */
  enviadosNoMes: { quantidade: number; valor: ValorPorMoeda };
  /**
   * Dos enviados NO MÊS, quantos já foram aprovados; null sem enviado.
   *
   * Por coorte, e não "aprovados no mês ÷ enviados no mês": nessa conta um
   * aprovado em outubro que foi enviado em setembro entrava no numerador e não
   * no denominador, e a taxa podia passar de 100%.
   */
  aceitosSobreEnviados: number | null;
  /** Enviados ainda válidos que vencem em até `DIAS_DE_AVISO` dias. */
  expiramEmBreve: { quantidade: number; valor: ValorPorMoeda };
};

/** Total do orçamento, recalculado dos itens -- a mesma conta da linha da lista. */
export function totalDe(o: OrcamentoComRelacoes): number {
  const itens = (o.itens ?? []).map((i) => ({
    preco_unit: Number(i.preco_unit),
    quantidade: Number(i.quantidade),
    desconto: Number(i.desconto),
    escolhido: i.escolhido,
  }));
  return totaisDoOrcamento(itens, Number(o.desconto) || 0).total;
}

function mesmoMes(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

/**
 * Dias inteiros até o fim da validade: 0 = vence hoje, 1 = amanhã. null sem
 * data, e negativo quando já passou (quem chama decide; `estadoDoOrcamento`
 * já trata o vencido).
 */
export function diasParaVencer(validoAte: string | null, agora: Date = new Date()): number | null {
  if (!validoAte) return null;
  const alvo = new Date(`${validoAte}T00:00:00`);
  if (isNaN(alvo.getTime())) return null;
  const hoje = new Date(agora);
  hoje.setHours(0, 0, 0, 0);
  return Math.round((alvo.getTime() - hoje.getTime()) / 86_400_000);
}

function somar(acc: ValorPorMoeda, moeda: string, valor: number) {
  acc[moeda] = (acc[moeda] ?? 0) + valor;
}

/**
 * Moedas ficam separadas: somar BRL com USD num número só seria um total sem
 * unidade. O "mês" do aprovado conta pela DECISÃO (`decidido_em`), não pela
 * criação -- um orçamento de março aprovado em abril é receita de abril.
 */
export function resumirOrcamentos(
  lista: OrcamentoComRelacoes[],
  agora: Date = new Date(),
): ResumoDeOrcamentos {
  const emAberto = { quantidade: 0, valor: {} as ValorPorMoeda };
  const aprovadoNoMes = { quantidade: 0, valor: {} as ValorPorMoeda };
  const enviadosNoMes = { quantidade: 0, valor: {} as ValorPorMoeda };
  const expiramEmBreve = { quantidade: 0, valor: {} as ValorPorMoeda };
  let aprovados = 0;
  let recusados = 0;
  let aprovadosDosEnviadosNoMes = 0;

  for (const o of lista) {
    const estado = estadoDoOrcamento(o);
    if (o.enviado_em && mesmoMes(new Date(o.enviado_em), agora)) {
      enviadosNoMes.quantidade++;
      somar(enviadosNoMes.valor, o.moeda, totalDe(o));
      if (estado === "aprovado") aprovadosDosEnviadosNoMes++;
    }
    if (estado === "enviado") {
      emAberto.quantidade++;
      somar(emAberto.valor, o.moeda, totalDe(o));
      const dias = diasParaVencer(o.valido_ate, agora);
      if (dias !== null && dias <= DIAS_DE_AVISO) {
        expiramEmBreve.quantidade++;
        somar(expiramEmBreve.valor, o.moeda, totalDe(o));
      }
    } else if (estado === "aprovado") {
      aprovados++;
      const quando = new Date(o.decidido_em ?? o.updated_at);
      if (mesmoMes(quando, agora)) {
        aprovadoNoMes.quantidade++;
        somar(aprovadoNoMes.valor, o.moeda, totalDe(o));
      }
    } else if (estado === "recusado") {
      recusados++;
    }
  }

  const decididos = aprovados + recusados;
  return {
    emAberto,
    aprovadoNoMes,
    taxaDeAprovacao: decididos === 0 ? null : aprovados / decididos,
    decididos,
    enviadosNoMes,
    aceitosSobreEnviados:
      enviadosNoMes.quantidade === 0 ? null : aprovadosDosEnviadosNoMes / enviadosNoMes.quantidade,
    expiramEmBreve,
  };
}

/** O link que o cliente abre: do endereço atual, para valer em produção, prévia e desenvolvimento. */
export const linkDoOrcamento = (token: string) => `${window.location.origin}/o/${token}`;

/** A situação como a lista a mostra. */
export type Situacao = "rascunho" | "enviado" | "aprovado" | "recusado" | "expirado";

/** Rascunho com a data passada continua rascunho: ninguém o recebeu para ele "vencer". */
export function situacaoDe(o: { status: string; valido_ate: string | null }): Situacao {
  return (o.status === "rascunho" ? "rascunho" : estadoDoOrcamento(o)) as Situacao;
}

export type FiltroDeOrcamento = "todos" | Situacao;
export const FILTROS_DE_ORCAMENTO: readonly FiltroDeOrcamento[] = ["todos", "rascunho", "enviado", "aprovado", "recusado", "expirado"];

export const passaNoFiltro = (o: OrcamentoComRelacoes, f: FiltroDeOrcamento) => f === "todos" || situacaoDe(o) === f;

/** Quantos cada aba traz, pela MESMA função que filtra a lista. */
export function contarPorSituacao(lista: OrcamentoComRelacoes[]): Record<FiltroDeOrcamento, number> {
  const c = Object.fromEntries(FILTROS_DE_ORCAMENTO.map((f) => [f, 0])) as Record<FiltroDeOrcamento, number>;
  for (const o of lista) { c.todos++; c[situacaoDe(o)]++; }
  return c;
}

/** Busca por número ("142", "ORC-0142"), cliente, empresa, título e item; cada palavra precisa aparecer. */
export function casaComBusca(o: OrcamentoComRelacoes, termo: string): boolean {
  const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return true;
  const texto = normalizarBusca([
    codigoDoOrcamento(o.numero), o.titulo, o.company?.name,
    o.contact && nomeDoContato(o.contact.first_name, o.contact.last_name),
    ...(o.itens ?? []).map((i) => i.nome),
  ].filter(Boolean).join(" "));
  return palavras.every((p) => texto.includes(p));
}

export type OrdemDeOrcamento = "numero" | "cliente" | "validade" | "valor";

/** Sem validade vai para o fim nos dois sentidos: não vence nem antes nem depois de ninguém. */
export function ordenarOrcamentos(
  lista: OrcamentoComRelacoes[], ordem: OrdemDeOrcamento, sentido: "asc" | "desc",
): OrcamentoComRelacoes[] {
  const s = sentido === "asc" ? 1 : -1;
  const valores = ordem === "valor" ? new Map(lista.map((o) => [o.id, totalDe(o)])) : null;
  return lista.slice().sort((a, b) => {
    if (ordem === "valor") return s * (valores!.get(a.id)! - valores!.get(b.id)!) || b.numero - a.numero;
    if (ordem === "cliente") return s * clienteDoOrcamento(a).nome.localeCompare(clienteDoOrcamento(b).nome, "pt-BR") || b.numero - a.numero;
    if (ordem === "validade") {
      if (!a.valido_ate || !b.valido_ate) return a.valido_ate ? -1 : b.valido_ate ? 1 : b.numero - a.numero;
      return s * a.valido_ate.localeCompare(b.valido_ate) || b.numero - a.numero;
    }
    return s * (a.numero - b.numero);
  });
}

/** "ORC-0142": o número sequencial no formato que se fala ao telefone. */
export function codigoDoOrcamento(numero: number): string {
  return `ORC-${String(numero).padStart(4, "0")}`;
}

/** Nome que identifica o cliente na linha: a empresa, e na falta dela a pessoa. */
export function clienteDoOrcamento(o: OrcamentoComRelacoes): { nome: string; apoio: string } {
  const pessoa = o.contact ? nomeDoContato(o.contact.first_name, o.contact.last_name) : "";
  const empresa = o.company?.name ?? "";
  const nome = empresa || pessoa || "Sem contato";
  // O subtítulo prefere o título do orçamento ("Plano Pro · 3 unidades"); sem
  // ele, a pessoa de contato quando o nome da linha já é a empresa.
  const apoio = o.titulo || (empresa ? pessoa : "") || "—";
  return { nome, apoio };
}


const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "ontem, 18:40" / "hoje, 09:05" / "7 out, 10:12" -- sempre no relógio LOCAL de quem lê. */
export function quandoFoiVisto(iso: string, agora: Date = new Date()): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const dois = (n: number) => String(n).padStart(2, "0");
  const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((dia(agora) - dia(d)) / 86_400_000);
  if (diff === 0) return `hoje, ${hora}`;
  if (diff === 1) return `ontem, ${hora}`;
  return `${d.getDate()} ${MESES[d.getMonth()]}, ${hora}`;
}

/**
 * "Visualizado 3 vezes · a última ontem, 18:40".
 *
 * O contador e a data da última abertura vêm de `visualizacoes` e
 * `ultima_visualizacao_em` (migrações 20261021120000 e 20261021150000); sem
 * elas (banco antigo) cai em `visto_em`, que é a PRIMEIRA abertura -- então
 * diz só "Visualizado", sem inventar número. Devolve null se nunca foi aberto.
 */
export function resumoDeVisualizacoes(
  o: { visualizacoes?: number | null; ultima_visualizacao_em?: string | null; visto_em?: string | null },
  agora: Date = new Date(),
): string | null {
  const n = Number(o.visualizacoes) || 0;
  const ultima = o.ultima_visualizacao_em ?? (n <= 1 ? o.visto_em : null) ?? null;
  if (n === 0 && !o.visto_em) return null;
  const vezes = n >= 1 ? `Visualizado ${n} ${n === 1 ? "vez" : "vezes"}` : "Visualizado";
  if (!ultima) return vezes;
  const quando = quandoFoiVisto(ultima, agora);
  if (!quando) return vezes;
  return n > 1 ? `${vezes} · a última ${quando}` : `${vezes} · ${quando}`;
}
