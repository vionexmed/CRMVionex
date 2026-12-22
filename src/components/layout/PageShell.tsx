import type { ReactNode } from "react";
import { Contagem, PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";

/** O AppLayout fornece o padding da página; a casca organiza seu conteúdo. */
export function PageShell({ title, description, contagem, actions, meta, voltar, toolbar,
  preencherAltura = false, surface = false, children, className,
}: {
  title: string;
  description?: string;
  contagem?: Contagem;
  actions?: ReactNode;
  meta?: ReactNode;
  voltar?: { para: string; rotulo: string };
  toolbar?: ReactNode;
  preencherAltura?: boolean;
  surface?: boolean;
  children: ReactNode;
  className?: string;
}) {
  if (surface) return (
    <div className={cn("-m-4 min-w-0 md:-mx-8 md:-my-6", className)}>
      <div className="px-4 pt-5 sm:px-6">
        <PageHeader title={title} description={description} contagem={contagem} actions={actions} meta={meta} voltar={voltar} />
      </div>
      {toolbar}
      {children}
    </div>
  );
  // As mesmas medidas de `Pagina`: 24px do título à barra (16 do gap + 8 do cabeçalho), 16 no resto.
  return (
    <div className={cn("flex min-w-0 flex-col gap-4", preencherAltura && "h-full min-h-0", className)}>
      <PageHeader title={title} description={description} contagem={contagem} actions={actions} meta={meta} voltar={voltar} />
      {toolbar}
      {preencherAltura ? <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div> : children}
    </div>
  );
}
