import { useId, useMemo } from "react";
import { CheckCircle2, Circle } from "@/components/icones";
import { Badge } from "@/components/ui/badge";
import { funilDoRamo } from "@/lib/perfil-da-empresa";
import { cn } from "@/lib/utils";
import { FUNIS } from "./funis";
import { BotaoDeSeguir, Rodape } from "./Rodape";
import type { PassoProps } from "./rascunho";

/** O primeiro funil. O que combina com o ramo vem na frente e já escolhido; as etapas aparecem como o caminho que são. */
export function PassoDoFunil({ rascunho: r, mudar, seguir, voltar, ocupado }: PassoProps) {
  const nome = useId();
  const sugerido = funilDoRamo(r.ramo);
  const funis = useMemo(() => [...FUNIS].sort((a, b) => Number(b.id === sugerido) - Number(a.id === sugerido)), [sugerido]);
  return (
    <div className="flex flex-1 flex-col">
      <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
        <legend className="sr-only">Modelo do funil</legend>
        {funis.map((f) => {
          const marcado = f.id === r.funil, Marca = marcado ? CheckCircle2 : Circle;
          return (
            <label key={f.id} className={cn(
              "relative flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 transition-[background-color,border-color,box-shadow] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-card",
              marcado ? "border-primary bg-accent ring-1 ring-inset ring-primary" : "border-border hover:border-primary/50 hover:shadow-card",
            )}>
              <input type="radio" name={nome} value={f.id} checked={marcado} onChange={() => mudar({ funil: f.id })} className="sr-only" />
              <span className="flex min-h-6 items-center gap-2">
                <Marca filled={marcado} aria-hidden="true" className={cn("h-5 w-5 shrink-0", marcado ? "text-primary" : "text-muted-foreground")} />
                <span className="min-w-0 flex-1 text-base font-semibold">{f.rotulo}</span>
                {f.id === sugerido && <Badge variant="outline" className="bg-card">Sugerido</Badge>}
              </span>
              <span className="flex gap-1" aria-hidden="true">
                {f.etapas.map(([etapa, chance]) => <span key={etapa} className="h-1.5 flex-1 rounded-full bg-primary-fill" style={{ opacity: marcado ? 0.25 + chance / 120 : 0.12 + chance / 400 }} />)}
              </span>
              <span className="text-sm text-muted-foreground">{f.etapas.map(([etapa]) => etapa).join(", ")}</span>
            </label>
          );
        })}
      </fieldset>
      <Rodape aoVoltar={voltar} ocupado={ocupado}><BotaoDeSeguir ocupado={ocupado} rotulo="Criar funil" enquanto="Criando…" onClick={() => seguir()} /></Rodape>
    </div>
  );
}
