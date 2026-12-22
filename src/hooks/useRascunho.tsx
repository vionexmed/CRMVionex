import { useCallback, useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { DescartarAlteracoes } from "@/components/padrao/DescartarAlteracoes";

type Estado = { sujo: boolean; ocupado: boolean };

export type Fechamento = {
  /** O que o formulário informa: tem coisa digitada? está gravando? */
  estado: MutableRefObject<Estado>;
  /** Fecha, ou pergunta antes quando há o que perder. `depois` troca o destino: "Cancelar" a edição não fecha a ficha. */
  fechar: (depois?: () => void) => void;
  /** A pergunta. Vai ao lado do diálogo ou da gaveta. */
  pergunta: ReactNode;
};

/**
 * O fechar de uma janela com formulário. Esc, clique fora, o X e "Cancelar" passam por
 * `fechar`, e nenhum deles joga fora o que foi digitado sem perguntar.
 *
 * É par de `useRascunho`, que fica onde os campos estão. Separados porque o formulário
 * costuma existir só com a janela aberta, e quem recebe o Esc é a janela.
 */
export function useFechamento(onFechar: () => void): Fechamento {
  const estado = useRef<Estado>({ sujo: false, ocupado: false });
  const padrao = useRef(onFechar);
  padrao.current = onFechar;
  const destino = useRef<(() => void) | null>(null);
  const [perguntando, setPerguntando] = useState(false);

  const fechar = useCallback((depois?: () => void) => {
    if (estado.current.ocupado) return;
    if (!estado.current.sujo) { (depois ?? padrao.current)(); return; }
    destino.current = depois ?? null;
    setPerguntando(true);
  }, []);

  const descartar = () => {
    setPerguntando(false);
    estado.current = { sujo: false, ocupado: false };
    (destino.current ?? padrao.current)();
  };

  return {
    estado, fechar,
    pergunta: <DescartarAlteracoes aberto={perguntando} onContinuar={() => setPerguntando(false)} onDescartar={descartar} />,
  };
}

/** Campo vazio, `null` e ausente são a mesma coisa: digitar e apagar não é mudança. */
export const impressaoDoRascunho = (valor: unknown) =>
  JSON.stringify(valor, (_chave, v: unknown) => (v === "" || v === null ? undefined : v)) ?? "";

/**
 * Compara o formulário com o que ele era ao abrir e avisa o fechamento quando mudou.
 * Também segura o recarregar e o fechar da aba.
 */
export function useRascunho(
  { estado }: Pick<Fechamento, "estado">,
  valor: unknown,
  { ativo = true, ocupado = false }: { /** A janela está aberta, ou a ficha está em edição. */ ativo?: boolean; ocupado?: boolean } = {},
) {
  const agora = impressaoDoRascunho(valor);
  const inicio = useRef(agora);
  const sujo = ativo && agora !== inicio.current;

  useEffect(() => { estado.current = { sujo, ocupado }; }, [estado, sujo, ocupado]);
  useEffect(() => () => { estado.current = { sujo: false, ocupado: false }; }, [estado]);
  useEffect(() => {
    if (!sujo) return;
    const segurar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [sujo]);

  /** O novo ponto de partida, junto do `setState` que recomeça o formulário. */
  const comecar = useCallback((v: unknown) => { inicio.current = impressaoDoRascunho(v); }, []);
  return { sujo, comecar };
}
