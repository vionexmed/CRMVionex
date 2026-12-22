import { ATIVIDADE_ICONE, ATIVIDADE_ROTULO, type ActivityType } from "@/lib/atividade-tipos";
import { cn } from "@/lib/utils";

/**
 * Fundo suave + cor do ícone por tipo, dos pares pastel do Fluent. Cor de estado não
 * serve aqui: reunião em laranja parecia aviso. Nota e tarefa são internas e ficam
 * neutras. A distinção fina continua sendo do ÍCONE; a cor só agrupa.
 */
export const TOM_DO_TIPO: Record<ActivityType, string> = {
  call: "bg-pastel-2 text-pastel-2-fg",
  email: "bg-pastel-6 text-pastel-6-fg",
  meeting: "bg-pastel-7 text-pastel-7-fg",
  note: "bg-neutral-soft text-muted-foreground",
  task: "bg-neutral-soft text-foreground",
  orcamento: "bg-pastel-3 text-pastel-3-fg",
};

/** O ícone do tipo num quadrado suave. */
export function TipoDeAtividade({ tipo, tamanho = "md", className }: {
  tipo: ActivityType;
  tamanho?: "sm" | "md";
  className?: string;
}) {
  const Icone = ATIVIDADE_ICONE[tipo];
  return (
    <span
      role="img"
      aria-label={ATIVIDADE_ROTULO[tipo]}
      title={ATIVIDADE_ROTULO[tipo]}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-md",
        tamanho === "md" ? "h-8 w-8" : "h-6 w-6",
        TOM_DO_TIPO[tipo], className,
      )}
    >
      <Icone aria-hidden="true" className={tamanho === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} />
    </span>
  );
}
