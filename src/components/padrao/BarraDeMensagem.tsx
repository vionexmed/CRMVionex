import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "@/components/icones";
import type { TipoIcone } from "@/components/icones";
import { cn } from "@/lib/utils";

const TONS = {
  info: { Icone: Info, caixa: "border-border bg-surface-2", icone: "text-muted-foreground" },
  sucesso: { Icone: CheckCircle2, caixa: "border-success-border bg-success-soft", icone: "text-success" },
  atencao: { Icone: AlertTriangle, caixa: "border-warning-border bg-warning-soft", icone: "text-warning" },
  perigo: { Icone: XCircle, caixa: "border-destructive-border bg-destructive-soft", icone: "text-destructive" },
} as const;

export interface BarraDeMensagemProps {
  tom?: keyof typeof TONS;
  /** Troca o ícone do tom (o relógio do prazo vencido). */
  Icone?: TipoIcone;
  children: ReactNode;
  /** À direita: um botão pequeno que resolve o que a mensagem diz. */
  acao?: ReactNode;
  title?: string;
  className?: string;
}

/** MessageBar do Fluent: um recado da tela, com o ícone do estado e, à direita, o que fazer. */
export function BarraDeMensagem({ tom = "info", Icone, children, acao, title, className }: BarraDeMensagemProps) {
  const t = TONS[tom];
  const Marca = Icone ?? t.Icone;
  return (
    <div role="status" title={title} className={cn("flex min-h-control shrink-0 items-center gap-2 rounded-md border py-1 pl-3 pr-1", t.caixa, className)}>
      <Marca aria-hidden="true" className={cn("h-5 w-5 shrink-0", t.icone)} />
      <div className="min-w-0 flex-1 py-1 text-sm text-foreground">{children}</div>
      {acao}
    </div>
  );
}
