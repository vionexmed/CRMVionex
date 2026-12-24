import { Component, type ErrorInfo, type ReactNode } from "react";
import { TelaDeErro, type Motivo } from "@/components/erro/TelaDeErro";
import { ehFalhaDeArquivo } from "@/lib/lazy-chunk";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /** Mudou, a proteção tenta desenhar de novo. */
  chave?: string;
  /** Dentro de uma ficha só ela cai: a lista ao lado continua de pé. */
  naFicha?: boolean;
}

interface State {
  erro: Error | null;
  id: string;
  /** Quantas vezes já se tentou desenhar de novo, neste mesmo lugar. */
  tentativas: number;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { erro: null, id: "", tentativas: 0 };

  static getDerivedStateFromError(erro: unknown): Partial<State> {
    return { erro: erro instanceof Error ? erro : new Error(String(erro)), id: `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}` };
  }

  componentDidCatch(erro: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", this.state.id, erro, info);
  }

  componentDidUpdate(antes: Props) {
    if (antes.chave !== this.props.chave && (this.state.erro || this.state.tentativas)) this.setState({ erro: null, id: "", tentativas: 0 });
  }

  render() {
    const { erro, id, tentativas } = this.state;
    if (!erro) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    const arquivo = ehFalhaDeArquivo(erro.message);
    const motivo: Motivo = !navigator.onLine ? "internet" : arquivo ? "versao" : "caiu";
    return (
      <TelaDeErro key={id} motivo={motivo} erro={erro.message} id={id} naFicha={this.props.naFicha}
        deNovo={motivo === "caiu" && tentativas > 0}
        // O arquivo que não veio fica marcado como falho até recarregar: desenhar de novo não o busca.
        aoTentar={arquivo ? undefined : () => this.setState((s) => ({ erro: null, id: "", tentativas: s.tentativas + 1 }))} />
    );
  }
}
