/**
 * Formatadores de dinheiro e data, em um lugar só.
 *
 * `formatCurrency` estava reescrito em **13 arquivos**, e em 12 deles o
 * `Intl.NumberFormat` era construído DENTRO da função — ou seja, um formatador
 * novo por célula renderizada. Construir `Intl.NumberFormat` é caro; numa tabela
 * de 50 linhas com 3 colunas de valor, são 150 construções por render.
 *
 * Data era pior: `toLocaleDateString` inline em **18 arquivos**, com formatos
 * que não combinavam entre telas vizinhas.
 *
 * Os formatadores aqui são criados uma vez e reusados. O cache por moeda existe
 * porque `deals.currency` é por registro — uma lista pode misturar BRL e USD.
 */

const cacheMoeda = new Map<string, Intl.NumberFormat>();

/**
 * A chave aceita o sufixo ":0" para a variante sem centavos -- `"BRL"` e
 * `"BRL:0"` são formatadores diferentes e precisam de entradas diferentes no
 * cache, senão o segundo devolveria o primeiro.
 */
function formatadorDe(chave: string): Intl.NumberFormat {
  let f = cacheMoeda.get(chave);
  if (!f) {
    const [escrita, semCentavos] = chave.split(":");
    const opcoes = semCentavos === "0" ? { maximumFractionDigits: 0 } : {};
    try {
      f = new Intl.NumberFormat("pt-BR", { style: "currency", currency: escrita.trim(), ...opcoes });
    } catch {
      // `deals.currency` é texto livre no banco, e a API e a importação gravam "R$" ou "real".
      // O Intl lança com isso, e UM negócio assim derrubava o Pipeline inteiro.
      f = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", ...opcoes });
    }
    cacheMoeda.set(chave, f);
  }
  return f;
}

/** "R$ 1.234,50". Aceita null para não obrigar cada chamador a tratar. */
export function formatarMoeda(valor: number | null | undefined, moeda = "BRL"): string {
  return formatadorDe(moeda || "BRL").format(Number(valor) || 0);
}

/**
 * "R$ 1.235" — sem centavos.
 *
 * Para faturamento de empresa e total de relatório, onde os centavos são ruído
 * e a largura da coluna importa. Existia duplicado em `reports/types.ts` (como
 * `fmt`) e em `Companies.formatRevenue`.
 */
export function formatarMoedaInteira(valor: number | null | undefined, moeda = "BRL"): string {
  return formatadorDe(`${moeda || "BRL"}:0`).format(Number(valor) || 0);
}

/** As moedas que o sistema oferece, com o rótulo do seletor. */
export const MOEDAS = [["BRL", "Real (R$)"], ["USD", "Dólar (US$)"], ["EUR", "Euro (€)"]] as const;

/**
 * O número que a pessoa DIGITOU, no jeito brasileiro ou no de planilha:
 * "R$ 1.200,50" → 1200.5; "1200.50" → 1200.5; "1.200" → 1200; "490" → 490.
 * Vazio, ilegível ou negativo → `null`: quem chama decide se é zero ou erro.
 *
 * Ponto sozinho é MILHAR quando seguido de exatamente três dígitos ("1.200", mas não
 * "0.125"); senão é decimal. Com os dois, o último símbolo é o decimal.
 *
 * Único de propósito: `Number(v.replace(",", "."))` transformava "1.500,00" em zero e
 * "1.500" em 1,5 -- dentro de um orçamento enviado ao cliente.
 */
export function lerNumero(bruto: string | number | null | undefined): number | null {
  let t = String(bruto ?? "").replace(/R\$|\s/gi, "");
  if (!t || !/^-?[\d.,]+$/.test(t)) return null;
  const virgula = t.lastIndexOf(",");
  const ponto = t.lastIndexOf(".");
  if (virgula >= 0 && ponto >= 0) {
    t = virgula > ponto ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (virgula >= 0) {
    t = t.replace(",", ".");
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Sem acento e em minúsculas, para "clinica" achar "Clínica". */
export function normalizarBusca(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/** "1.234" — número simples com separador de milhar. */
export function formatarNumero(valor: number | null | undefined): string {
  return numeroSimples.format(Number(valor) || 0);
}

const numeroSimples = new Intl.NumberFormat("pt-BR");
const comCentavos = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "1.500,00", sem o símbolo: o texto de dentro de um campo de valor. */
export function formatarValorDigitado(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : comCentavos.format(v);
}

const cachePercentual = new Map<number, Intl.NumberFormat>();

/** "41,5%", com vírgula. `casas` é o máximo; zero à direita não aparece. */
export function formatarPercentual(valor: number | null | undefined, casas = 1): string {
  let f = cachePercentual.get(casas);
  if (!f) {
    f = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: casas });
    cachePercentual.set(casas, f);
  }
  return `${f.format(Number(valor) || 0)}%`;
}

/** "340 B", "12,4 KB", "3,1 MB". */
export function formatarTamanho(bytes: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  const f = (n: number) => numeroSimples.format(Math.round(n * 10) / 10);
  return kb < 1024 ? `${f(kb)} KB` : `${f(kb / 1024)} MB`;
}

/**
 * "R$ 1,2 mil" / "R$ 3,4 mi" — para eixo de gráfico e cabeçalho de coluna, onde
 * o valor exato não cabe e não é o ponto.
 */
export function formatarMoedaCurta(valor: number | null | undefined, moeda = "BRL"): string {
  const n = Number(valor) || 0;
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${formatarMoeda(n / 1_000_000, moeda)} mi`.replace(",00", "");
  if (abs >= 1_000) return `${formatarMoeda(n / 1_000, moeda)} mil`.replace(",00", "");
  return formatarMoedaInteira(n, moeda);
}

/**
 * Lê uma data do banco sem trocar o dia.
 *
 * Coluna DATE chega como "2026-09-01", e `new Date("2026-09-01")` é meia-noite
 * em UTC: 21h do dia 31 de agosto no Brasil. A previsão de fechamento e a
 * validade do orçamento apareciam UM DIA ANTES do gravado. Data pura é montada
 * no fuso de quem lê; instante com hora segue o caminho normal.
 */
export function lerData(d: string | Date): Date {
  if (typeof d !== "string") return d;
  const pura = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  return pura ? new Date(Number(pura[1]), Number(pura[2]) - 1, Number(pura[3])) : new Date(d);
}

/** "2026-09-01" no fuso de quem lê: a chave de um dia. `toISOString` daria o dia seguinte depois das 21h. */
export function chaveDoDia(d: string | Date): string {
  const data = lerData(d);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

/**
 * O valor de um `<input type="datetime-local">`, no fuso de quem usa. Cortar o texto do
 * banco (`iso.slice(0, 16)`) põe a hora de UTC no campo: abrir e salvar mudava o horário.
 * Na volta, `new Date(valor).toISOString()`.
 */
export function paraCampoDeDataHora(d: string | Date): string {
  const data = lerData(d);
  if (isNaN(data.getTime())) return "";
  return `${chaveDoDia(data)}T${String(data.getHours()).padStart(2, "0")}:${String(data.getMinutes()).padStart(2, "0")}`;
}

const dataCurta = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const dataLonga = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });
const dataDia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

/** "12 set" — dentro de linha e de chip, onde o ano é ruído. */
export function formatarDataCurta(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : dataCurta.format(data);
}

/** "12/09/2026" — quando o ano importa. */
export function formatarData(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : dataDia.format(data);
}

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "7 out", para rótulo de gráfico e de período. */
export function diaCurto(d: Date): string {
  return `${d.getDate()} ${MESES_CURTOS[d.getMonth()]}`;
}

/** "1–21 set", "28 set – 4 out", "1–21 out 2025", "29 dez 2025 – 4 jan 2026". As duas pontas entram. */
export function intervaloCurto(de: Date, ate: Date, comAno = false): string {
  if (de.getFullYear() !== ate.getFullYear()) return `${diaCurto(de)} ${de.getFullYear()} – ${diaCurto(ate)} ${ate.getFullYear()}`;
  const texto = de.toDateString() === ate.toDateString()
    ? diaCurto(de)
    : de.getMonth() === ate.getMonth() ? `${de.getDate()}–${diaCurto(ate)}` : `${diaCurto(de)} – ${diaCurto(ate)}`;
  return comAno ? `${texto} ${ate.getFullYear()}` : texto;
}

const dataPorExtenso = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });

/** "21 de outubro de 2026" — datas de criação nas listas do padrão da plataforma. */
export function formatarDataPorExtenso(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : dataPorExtenso.format(data);
}

/** "12/09/2026 14:30" — para registro e auditoria, onde a hora é o dado. */
export function formatarDataHora(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : dataLonga.format(data);
}

const dataHoraCurta = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
});
const mesAno = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const horaMinuto = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * "12 set, 14:30" — para linha do tempo e registro de execução, onde a HORA é o
 * dado e o ano é ruído. Era o formato mais repetido do projeto: seis arquivos
 * escreviam as quatro opções à mão.
 */
export function formatarDataHoraCurta(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : dataHoraCurta.format(data);
}

/**
 * "14:30" — só a hora.
 *
 * Para "atualizado às", e para mensagem do dia de hoje, onde repetir a data
 * seria ruído. Três arquivos escreviam as duas opções à mão.
 */
export function formatarHora(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : horaMinuto.format(data);
}

/** "setembro de 2026" — cabeçalho de navegador de mês. */
export function formatarMesAno(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  return isNaN(data.getTime()) ? "—" : mesAno.format(data);
}

const relativo = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });

/**
 * "há 3 dias", "em 2 meses".
 *
 * `Intl.RelativeTimeFormat` é nativo e custa zero byte. `formatDistanceToNow` do
 * date-fns dá o mesmo resultado ao preço de trazer o locale pt-BR inteiro no
 * pacote — e ainda é mais verboso: "há menos de um minuto" tem 21 caracteres, e
 * foi o que quebrou o layout do card do kanban.
 */
export function formatarTempoRelativo(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const data = lerData(d);
  if (isNaN(data.getTime())) return "—";

  const segundos = (data.getTime() - Date.now()) / 1000;
  const escala: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unidade, tamanho] of escala) {
    if (Math.abs(segundos) >= tamanho) {
      return relativo.format(Math.round(segundos / tamanho), unidade);
    }
  }
  return "agora";
}

/**
 * "1 contato" / "340 contatos" — só a palavra, sem o número.
 *
 * O plural sai do singular com "s", o que cobre contato, empresa, atividade,
 * template e sequência. O parâmetro `plural` existe para o que não segue a
 * regra: "negócio no funil" vira "negócios no funil", não "negócio no funils",
 * e "automação" vira "automações".
 *
 * Estava escrito à mão em nove cabeçalhos de página, cada um com o seu ternário
 * dentro de template string -- que é exatamente o que misturava contagem viva
 * com texto fixo no mesmo campo.
 */
export function pluralizar(n: number, singular: string, plural?: string): string {
  return n === 1 ? singular : plural ?? `${singular}s`;
}

