/**
 * A primeira visita também tem foto. Enquanto os dados não chegam, a MESMA página é montada com
 * dados de amostra, fora da vista, fotografada e desmontada, tudo antes de o navegador pintar. O
 * esqueleto que aparece é o dela: os mesmos cartões, colunas, abas e botões, na largura da janela
 * de agora. Nenhuma tela precisa de um desenho de espera, e a que mudar muda o seu junto.
 *
 * O ensaio não fala com o mundo: consulta não sai (`ClienteDeEnsaio`), navegar não navega e o tempo
 * real não é assinado (`useEnsaiando`).
 */
import { useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient, type DefaultedQueryObserverOptions, type QueryKey, type QueryObserverOptions } from "@tanstack/react-query";
import { UNSAFE_NavigationContext as ContextoDeNavegacao } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { fotografar, type Foto } from "@/lib/foto-da-tela";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { amostraDe } from "./amostra";
import { ContextoDoEnsaio } from "./ensaiando";
import { naQuantidade, nomeDa, quantidadesGuardadas } from "./quantidades";

/** O que já está em cache vale mais que a amostra: a página sai com a quantidade certa. */
export class ClienteDeEnsaio extends QueryClient {
  private readonly guardadas = quantidadesGuardadas();
  constructor(private readonly deVerdade: QueryClient, private readonly eu: string) { super(); }

  private amostra(chave: QueryKey) {
    return naQuantidade(chave, amostraDe(chave, { emCache: (c) => this.deVerdade.getQueryData(c), eu: this.eu, jaVista: (c) => nomeDa(c) in this.guardadas }), this.guardadas);
  }

  defaultQueryOptions<A = unknown, B = Error, C = A, D = A, E extends QueryKey = QueryKey, F = never>(
    opcoes: QueryObserverOptions<A, B, C, D, E, F> | DefaultedQueryObserverOptions<A, B, C, D, E>,
  ): DefaultedQueryObserverOptions<A, B, C, D, E> {
    if (opcoes._defaulted) return opcoes as DefaultedQueryObserverOptions<A, B, C, D, E>;
    const chave = opcoes.queryKey;
    const dados = opcoes.enabled === false || !chave ? undefined : this.deVerdade.getQueryData(chave) ?? this.amostra(chave);
    return {
      ...super.defaultQueryOptions(opcoes as QueryObserverOptions<A, B, C, D, E, F>),
      enabled: false, refetchInterval: false, initialData: dados as D | undefined, placeholderData: undefined,
    };
  }
}

const PARADO = { createHref: () => "", go() {}, push() {}, replace() {} };

export type Lugar = { topo: number; esquerda: number; largura: number; altura: number };

export function Ensaio({ className, lugar, aoFotografar, children }: {
  className?: string;
  /** Onde a página de verdade está, dentro da folha. */
  lugar: Lugar;
  /** `null` quando a página não se montou com a amostra: fica valendo o desenho padrão. */
  aoFotografar: (foto: Foto | null) => void;
  children: ReactNode;
}) {
  const palco = useRef<HTMLDivElement>(null);
  const consultas = useQueryClient();
  const { user } = useAuth();
  const cliente = useMemo(() => new ClienteDeEnsaio(consultas, user?.id ?? ""), [consultas, user?.id]);
  const navegacao = useContext(ContextoDeNavegacao);
  const semSair = useMemo(() => ({ ...navegacao, navigator: PARADO }), [navegacao]);
  const avisar = useRef(aoFotografar);
  avisar.current = aoFotografar;

  useLayoutEffect(() => {
    const el = palco.current;
    const casca = el?.closest<HTMLElement>("[data-casca]");
    if (!el || !casca) return avisar.current(null);
    let feito = false;
    const tentar = () => {
      // O arquivo da rota ainda vem: a página se monta aqui e na de verdade ao mesmo tempo.
      if (feito || el.querySelector("[data-espera-da-rota]")) return;
      feito = true;
      let foto: Foto | null = null;
      try { if (!el.querySelector("[data-erro]")) foto = fotografar(casca, el); } catch (e) { console.warn("Ensaio da tela sem foto", e); }
      avisar.current(foto);
    };
    const arvore = new MutationObserver(tentar);
    arvore.observe(el, { childList: true, subtree: true });
    // Depois das atualizações que a própria montagem pede (um botão que vai para o cabeçalho), e antes de pintar.
    queueMicrotask(tentar);
    return () => { feito = true; arvore.disconnect(); };
  }, []);

  return (
    <div ref={palco} aria-hidden="true" {...{ inert: "" }} className="vx-ensaio pointer-events-none absolute" style={{ top: lugar.topo, left: lugar.esquerda, width: lugar.largura, height: lugar.altura }}>
      <ErrorBoundary fallback={<span data-erro />}>
        <ContextoDoEnsaio.Provider value>
          <QueryClientProvider client={cliente}>
            <ContextoDeNavegacao.Provider value={semSair}>
              <div className={cn("vx-page h-full", className)}>{children}</div>
            </ContextoDeNavegacao.Provider>
          </QueryClientProvider>
        </ContextoDoEnsaio.Provider>
      </ErrorBoundary>
    </div>
  );
}
