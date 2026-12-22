import { Suspense, useCallback, useRef, useState, type ReactNode } from "react";
import { lazyChunk } from "@/lib/lazy-chunk";
import { JANELAS } from "@/paginas";
import { ContextoDeCriar, type Criar } from "./criar";

/** Os seis formulários só são baixados quando alguém cria alguma coisa. */
const JanelaDeCriar = lazyChunk(JANELAS.Criar);

/** Onde o foco estava. O item do menu some com ele; quem fica é o botão que o abriu. */
function deOndeVeio(): HTMLElement | null {
  const ativo = document.activeElement;
  const menu = ativo?.closest('[role="menu"]');
  return (menu ? document.getElementById(menu.getAttribute("aria-labelledby") ?? "") : ativo) as HTMLElement | null;
}

/** Quanto a janela leva para sair da tela. */
const SAIDA_MS = 300;

/** Criar qualquer registro de qualquer tela. A janela abre por cima, e a tela continua onde estava. */
export function ProvedorDeCriar({ children }: { children: ReactNode }) {
  const [atual, setAtual] = useState<{ pedido: Criar; vez: number; aberta: boolean } | null>(null);
  const origem = useRef<HTMLElement | null>(null);
  const criar = useCallback((pedido: Criar) => {
    origem.current = deOndeVeio();
    setAtual((a) => ({ pedido, vez: (a?.vez ?? 0) + 1, aberta: true }));
  }, []);
  const fechar = useCallback(() => {
    setAtual((a) => (a ? { ...a, aberta: false } : a));
    // Quem usa o teclado continua de onde estava, a menos que o foco já tenha ido a outro lugar.
    // Pergunta de novo enquanto a janela não sai: numa máquina lenta ela ainda está na tela
    // quando o tempo dela acaba, e o foco morria junto com ela.
    let vezes = 0;
    const devolver = () => {
      const atual = document.activeElement;
      if (atual?.closest('[role="dialog"]') && ++vezes < 10) { window.setTimeout(devolver, 100); return; }
      if (atual === document.body) origem.current?.focus({ preventScroll: true });
    };
    window.setTimeout(devolver, SAIDA_MS);
  }, []);
  return (
    <ContextoDeCriar.Provider value={criar}>
      {children}
      <Suspense fallback={null}>
        {/* A `vez` na chave: cada pedido é um formulário novo, com o que ele trouxe. */}
        {atual && <JanelaDeCriar key={atual.vez} pedido={atual.pedido} aberta={atual.aberta} onFechar={fechar} />}
      </Suspense>
    </ContextoDeCriar.Provider>
  );
}
