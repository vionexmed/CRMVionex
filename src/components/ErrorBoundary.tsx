import { Component, ReactNode } from "react";
import { AlertTriangle, RefreshCw, Bug } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { EMAIL_DE_SUPORTE } from "@/lib/plataforma";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  /** Mudou, a proteção tenta desenhar de novo. */
  chave?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorId: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorId: "" };
  }

  static getDerivedStateFromError(error: Error): State {
    const errorId = `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    return { hasError: true, error, errorId };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("[ErrorBoundary]", this.state.errorId, error, errorInfo);
  }

  componentDidUpdate(antes: Props) {
    if (this.state.hasError && antes.chave !== this.props.chave) this.setState({ hasError: false, error: null, errorId: "" });
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center" role="alert" data-erro>
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-lg bg-destructive/10">
            <AlertTriangle className="h-8 w-8 text-destructive" />
          </div>
          <h2 className="vx-titulo-painel">Algo deu errado</h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Esta parte da tela travou. Recarregue a página; o que estava salvo continua salvo.
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            ID: {this.state.errorId}
          </p>
          {this.state.error && (
            <p className="mt-1 max-w-lg break-all rounded bg-muted px-3 py-2 font-mono text-xs text-destructive">
              {this.state.error.message}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              <RefreshCw />Recarregar
            </Button>
            <Button variant="outline" size="sm" onClick={() => {
              const subject = encodeURIComponent(`Bug Report: ${this.state.errorId}`);
              const body = encodeURIComponent(`Erro: ${this.state.error?.message}\n\nID: ${this.state.errorId}\nURL: ${window.location.href}`);
              window.open(`mailto:${EMAIL_DE_SUPORTE}?subject=${subject}&body=${body}`);
            }}>
              <Bug />Reportar
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
