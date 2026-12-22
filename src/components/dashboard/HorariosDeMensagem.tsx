/** Quando as mensagens chegam, para saber em que hora a equipe precisa estar. */
import { CartaoDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import type { SdrPeriod } from "@/hooks/useSdrMetrics";
import { formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { useMensagensPorHora } from "./useAtendimento";

export function HorariosDeMensagem({ period }: { period: SdrPeriod }) {
  const { data, isLoading, isError } = useMensagensPorHora(period);
  return (
    <CartaoDeRelatorio
      titulo="Horários" descricao="Mensagens recebidas por hora" carregando={isLoading}
      vazio={isError ? "Não foi possível carregar." : !(data ?? []).some((d) => d.total > 0) && "Nenhuma mensagem recebida no período."}
    >
      <BarrasPorHora dados={data ?? []} />
    </CartaoDeRelatorio>
  );
}

/** O pico leva a cor cheia e o rótulo embaixo dele. */
export function BarrasPorHora({ dados: lista }: { dados: { hora: number; total: number }[] }) {
  const max = Math.max(0, ...lista.map((d) => d.total));
  if (max === 0) return null;
  const iPico = lista.findIndex((d) => d.total === max);
  const fim = lista[lista.length - 1].hora + 1;
  // Posição do rótulo do pico: o centro da barra, em % da largura.
  const centroPico = ((iPico + 0.5) / lista.length) * 100;

  return (
    <figure aria-label={`Mensagens recebidas por hora; pico às ${lista[iPico].hora}h`}>
      <div className="flex h-44 items-end gap-1.5">
        {lista.map((d, i) => (
          <span
            key={d.hora}
            title={`${d.hora}h: ${formatarNumero(d.total)} ${pluralizar(d.total, "mensagem", "mensagens")}`}
            className={cn("flex-1 rounded-t", i === iPico ? "bg-primary" : "bg-primary/30")}
            style={{ height: `${Math.max(4, (d.total / max) * 100)}%` }}
          />
        ))}
      </div>
      <figcaption className="relative mt-2 h-4 text-xs text-muted-foreground">
        {/* As pontas saem quando o rótulo do pico encostaria nelas. */}
        {iPico > 1 && <span className="absolute left-0">{lista[0].hora}h</span>}
        <span
          className={cn("absolute whitespace-nowrap", iPico === 0 ? "" : iPico === lista.length - 1 ? "-translate-x-full" : "-translate-x-1/2")}
          style={{ left: iPico === 0 ? 0 : iPico === lista.length - 1 ? "100%" : `${centroPico}%` }}
        >
          Pico às {lista[iPico].hora}h
        </span>
        {iPico < lista.length - 2 && <span className="absolute right-0">{fim}h</span>}
      </figcaption>
    </figure>
  );
}
