import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { comLicenca } from "@/lib/ficha-aberta";

export type MudancaDeParametros = Record<string, string | null | undefined>;

/**
 * O que está ligado numa lista (busca, filtros, ordem, página) mora na URL: voltar da ficha
 * de um cliente devolve a lista como estava, e o link enviado a um colega abre igual.
 *
 * `mudar` troca vários parâmetros de uma vez e pode ser chamado mais de uma vez seguida: o
 * `setSearchParams` com função parte sempre da URL do último desenho, e a segunda chamada
 * apagava a primeira.
 */
export function useParametrosDaUrl() {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const atual = useRef(params);
  const estado = useRef<unknown>(state);
  atual.current = params;
  estado.current = state;

  const mudar = useCallback((mudanca: MudancaDeParametros) => {
    const proximo = new URLSearchParams(atual.current);
    for (const [chave, valor] of Object.entries(mudanca)) {
      if (valor) proximo.set(chave, valor); else proximo.delete(chave);
    }
    if (proximo.toString() === atual.current.toString()) return;
    atual.current = proximo;
    // `replace`: filtrar não é navegar, e o Voltar do navegador sai da tela, não do filtro.
    setParams(proximo, { replace: true, state: estado.current });
  }, [setParams]);

  return { params, mudar };
}

/**
 * O campo de busca: `texto` acompanha a digitação, `termo` é o que está na URL e vai para a
 * consulta, um instante depois. Voltar ou abrir um link com outra busca atualiza o campo.
 */
export function useBuscaNaUrl(naUrl: string, gravar: (termo: string) => void, atrasoMs = 300) {
  const [texto, setTexto] = useState(naUrl);
  const gravado = useRef(naUrl);
  const gravarAgora = useRef(gravar);
  gravarAgora.current = gravar;

  useEffect(() => {
    if (naUrl === gravado.current) return;
    gravado.current = naUrl;
    setTexto(naUrl);
  }, [naUrl]);

  useEffect(() => {
    if (texto === gravado.current) return;
    const espera = window.setTimeout(() => { gravado.current = texto; gravarAgora.current(texto); }, atrasoMs);
    return () => window.clearTimeout(espera);
  }, [texto, atrasoMs]);

  return { texto, setTexto };
}

/** `?pagina=` conta a partir de 1; as listas, a partir de 0. */
export const paginaDaUrl = (valor: string | null) => Math.max(0, (Number.parseInt(valor ?? "", 10) || 1) - 1);
export const paginaParaUrl = (pagina: number) => (pagina > 0 ? String(pagina + 1) : null);

/**
 * A página pedida não existe mais: o link é antigo, ou a lista encolheu. O PostgREST responde
 * com erro (e não com lista vazia), e a tela ficaria em "não foi possível carregar".
 */
export function useVoltarAPrimeira(
  pagina: number, { erro, vazia }: { erro: unknown; /** Respondeu, e sem nenhuma linha. */ vazia: boolean }, irPara: (pagina: number) => void,
) {
  const passou = pagina > 0 && (vazia || (erro as { code?: string } | null)?.code === "PGRST103");
  const ir = useRef(irPara);
  ir.current = irPara;
  useEffect(() => { if (passou) ir.current(0); }, [passou]);
}

const DA_LISTA = "fichaDaLista";

/**
 * A ficha aberta sobre a lista (`?id=`). Abrir é navegar, então o Voltar fecha. Fechar no X
 * também VOLTA quando a ficha foi aberta daqui: empilhando mais uma entrada, o Voltar
 * reabriria a ficha que a pessoa acabou de fechar.
 */
export function useFichaNaUrl(parametro = "id") {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const estado = (state ?? {}) as Record<string, unknown>;

  const abrir = (id: string) => comLicenca(() => {
    if (id === params.get(parametro)) return;
    const proximo = new URLSearchParams(params);
    proximo.set(parametro, id);
    // De uma ficha para a vizinha troca no lugar: o Voltar sai da ficha, não passa por todas.
    const vizinha = params.has(parametro);
    setParams(proximo, { replace: vizinha, state: vizinha ? estado : { ...estado, [DA_LISTA]: true } });
  });
  const fechar = () => {
    if (estado[DA_LISTA]) { navigate(-1); return; }
    const proximo = new URLSearchParams(params);
    proximo.delete(parametro);
    setParams(proximo, { replace: true, state: estado });
  };
  return { id: params.get(parametro), abrir, fechar };
}

type Sentido = "asc" | "desc";

/** A ordenação da lista na URL (`?ordem=` e `?sentido=`), com o mesmo formato de `useOrdenacao`. */
export function useOrdenacaoNaUrl<K extends string>(
  { params, mudar }: ReturnType<typeof useParametrosDaUrl>, colunas: readonly K[], padrao: K,
) {
  /** A ordem de sempre começa do mais recente; uma coluna escolhida, do começo. */
  const natural = (coluna: K): Sentido => (coluna === padrao ? "desc" : "asc");
  const lida = params.get("ordem") as K;
  const sortKey = colunas.includes(lida) ? lida : padrao;
  const sentido = params.get("sentido");
  const sortDir: Sentido = sentido === "asc" || sentido === "desc" ? sentido : natural(sortKey);
  // O padrão não vai para a URL, e a ordem nova começa da primeira página.
  const gravar = (coluna: K, para: Sentido) =>
    mudar({ ordem: coluna === padrao ? null : coluna, sentido: para === natural(coluna) ? null : para, pagina: null });
  return {
    sortKey, sortDir,
    toggleSort: (coluna: K) => gravar(coluna, coluna === sortKey ? (sortDir === "asc" ? "desc" : "asc") : "asc"),
    setSortDir: (para: Sentido) => gravar(sortKey, para),
  };
}
