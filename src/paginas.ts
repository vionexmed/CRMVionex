/**
 * De onde vem o código de cada página. Lugar único: o `App` monta as rotas com ele, e a casca
 * baixa a página ANTES do clique (ao apontar para o item da lateral e quando o navegador está
 * parado), para trocar de tela não passar por uma tela de espera.
 */
export const PAGINAS = {
  Dashboard: () => import("./pages/Dashboard"),
  Contacts: () => import("./pages/Contacts"),
  Companies: () => import("./pages/Companies"),
  Produtos: () => import("./pages/Produtos"),
  Orcamentos: () => import("./pages/Orcamentos"),
  Deals: () => import("./pages/Deals"),
  DealDetail: () => import("./pages/DealDetail"),
  Activities: () => import("./pages/Activities"),
  Atendimento: () => import("./pages/Atendimento"),
  Reports: () => import("./pages/Reports"),
  Agente: () => import("./pages/Agente"),
} as const;

/** O que abre por cima de qualquer tela. */
export const JANELAS = {
  Busca: () => import("./components/CommandPalette").then((m) => ({ default: m.CommandPalette })),
  Criar: () => import("./components/criar/JanelaDeCriar").then((m) => ({ default: m.JanelaDeCriar })),
} as const;

const DA_ROTA: Record<string, (() => Promise<unknown>)[]> = {
  "/dashboard": [PAGINAS.Dashboard],
  "/contacts": [PAGINAS.Contacts],
  "/companies": [PAGINAS.Companies],
  "/produtos": [PAGINAS.Produtos],
  "/orcamentos": [PAGINAS.Orcamentos],
  "/deals": [PAGINAS.Deals, PAGINAS.DealDetail],
  "/activities": [PAGINAS.Activities],
  "/atendimento": [PAGINAS.Atendimento],
  "/reports": [PAGINAS.Reports],
  "/agente": [PAGINAS.Agente],
};

/** Falhou? Sem problema: é um adiantamento, e o clique tenta de novo com o tratamento do `App`. */
const adiantar = (baixar: () => Promise<unknown>) => baixar().then(() => {}, () => {});

export function adiantarPagina(rota: string) {
  for (const baixar of DA_ROTA[rota] ?? []) void adiantar(baixar);
}

/** O dia a dia, uma página por vez, com o navegador ocioso. Quem economiza dados não baixa nada antes. */
export function adiantarPaginasDoDia(): () => void {
  const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conexao?.saveData) return () => {};
  // As janelas primeiro: são pequenas, e o clique nelas espera resposta na hora.
  const fila: (() => Promise<unknown>)[] = [JANELAS.Busca, JANELAS.Criar, PAGINAS.Contacts, PAGINAS.Deals, PAGINAS.DealDetail, PAGINAS.Activities, PAGINAS.Atendimento, PAGINAS.Companies, PAGINAS.Orcamentos];
  let cancelado = false;
  let espera = 0;
  const proxima = () => {
    const baixar = fila.shift();
    if (cancelado || !baixar) return;
    void adiantar(baixar).then(agendar);
  };
  const agendar = () => { if (!cancelado) espera = window.setTimeout(proxima, 400); };
  espera = window.setTimeout(proxima, 2500);
  return () => { cancelado = true; window.clearTimeout(espera); };
}
