/**
 * O que espera ação agora, e quando as mensagens chegam. Cada pendência é um link para a tela
 * onde se age, já filtrada: um número sem caminho obriga a procurar.
 *
 * Só entra pendência com fonte no banco (ver usePendencias.ts e useAtendimento.ts).
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Briefcase, ChevronRight, Clock, FileText, MessageCircle, type TipoIcone } from "@/components/icones";
import { CartaoDeRelatorio } from "@/components/reports/CartaoDeRelatorio";
import type { ActivityType } from "@/lib/atividade-tipos";
import { formatarMoedaInteira, formatarNumero, pluralizar } from "@/lib/formato";
import { DIAS_DE_AVISO, diasParaVencer } from "@/lib/orcamento-resumo";
import { cn } from "@/lib/utils";
import type { SdrPeriod } from "@/hooks/useSdrMetrics";
import { TETO_PARADOS, useAtividadesAtrasadas, useNegociosParados, usePropostasVencendo } from "./usePendencias";
import { tempoDeEspera, useLeadsAguardando, useMensagensPorHora } from "./useAtendimento";

/** Plural por tipo: "ligação" não vira "ligaçãos". */
const TIPO_PLURAL: Record<ActivityType, [string, string]> = {
  call: ["ligação", "ligações"],
  email: ["e-mail", "e-mails"],
  meeting: ["reunião", "reuniões"],
  note: ["nota", "notas"],
  task: ["tarefa", "tarefas"],
  orcamento: ["orçamento", "orçamentos"],
};

function Linha({ icone: Icone, titulo, detalhe, para }: { icone: TipoIcone; titulo: string; detalhe: string; para: string }) {
  return (
    <li>
      <Link
        to={para}
        className="flex min-h-14 items-center gap-3 rounded-md px-2 py-2 outline-none transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground"><Icone className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{titulo}</span>
          <span className="block truncate text-xs text-muted-foreground">{detalhe}</span>
        </span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

function quandoVence(dias: number | null, quantas: number): string {
  const verbo = quantas === 1 ? "vence" : "vencem";
  if (dias === 0) return `${verbo} hoje`;
  if (dias === 1) return `${verbo} amanhã`;
  return `${verbo} em até ${dias ?? DIAS_DE_AVISO} dias`;
}

export function Pendencias({ aguardando, carregandoMetricas }: {
  /** `aguardandoHumano` do sdr_metrics: leads sem nenhuma abordagem. */
  aguardando: number | null;
  carregandoMetricas: boolean;
}) {
  // A contagem é a do indicador; esta consulta só traz desde quando o mais antigo espera.
  const fila = useLeadsAguardando(!!aguardando && aguardando > 0);
  const atividades = useAtividadesAtrasadas();
  const parados = useNegociosParados();
  const propostas = usePropostasVencendo();

  const carregando = carregandoMetricas || atividades.isLoading || parados.isLoading || propostas.isLoading;
  const falhas = [
    atividades.error && "atividades atrasadas",
    parados.error && "negócios parados",
    propostas.error && "orçamentos a vencer",
  ].filter(Boolean) as string[];

  const linhas: ReactNode[] = [];
  if (aguardando && aguardando > 0) {
    linhas.push(
      <Linha
        key="aguardando" icone={MessageCircle} para="/contacts?estagio=lead"
        titulo={`${formatarNumero(aguardando)} ${pluralizar(aguardando, "lead aguardando", "leads aguardando")}`}
        detalhe={fila.data?.[0] ? `O mais antigo espera há ${tempoDeEspera(fila.data[0].desde)}` : "Sem nenhuma abordagem"}
      />,
    );
  }

  const a = atividades.data;
  if (a && a.total > 0) {
    const tipos = a.porTipo ? (Object.entries(a.porTipo) as [ActivityType, number][]).sort((x, y) => y[1] - x[1]) : [];
    linhas.push(
      <Linha
        key="atividades" icone={Clock} para="/activities?prazo=atrasadas"
        titulo={`${formatarNumero(a.total)} ${pluralizar(a.total, "atividade atrasada", "atividades atrasadas")}`}
        detalhe={tipos.length > 0 ? tipos.map(([t, n]) => `${n} ${TIPO_PLURAL[t][n === 1 ? 0 : 1]}`).join(", ") : "Prazo vencido"}
      />,
    );
  }

  const p = parados.data;
  if (p && p.length > 0) {
    const soma = p.reduce((s, d) => s + d.valor, 0);
    // O MENOR tempo parado da lista é o que vale para todos.
    const menorParado = Math.min(...p.map((d) => d.dias));
    linhas.push(
      <Linha
        key="parados" icone={Briefcase} para="/deals?visao=list&parados=7"
        titulo={`${p.length >= TETO_PARADOS ? `${TETO_PARADOS}+` : formatarNumero(p.length)} ${pluralizar(p.length, "negócio parado", "negócios parados")}`}
        detalhe={`${soma > 0 ? `${formatarMoedaInteira(soma)}, s` : "S"}em atividade há ${Number.isFinite(menorParado) ? menorParado : 7} dias ou mais`}
      />,
    );
  }

  const o = propostas.data;
  if (o && o.length > 0) {
    linhas.push(
      <Linha
        key="propostas" icone={FileText} para="/orcamentos?situacao=enviado"
        titulo={`${formatarNumero(o.length)} ${pluralizar(o.length, "orçamento", "orçamentos")} ${quandoVence(diasParaVencer(o[0].validoAte), o.length)}`}
        detalhe={o.slice(0, 2).map((x) => x.nome).join(", ") + (o.length > 2 ? ` e mais ${o.length - 2}` : "")}
      />,
    );
  }

  return (
    <CartaoDeRelatorio titulo="Pendências" descricao="O que espera ação agora" carregando={carregando} vazio={linhas.length === 0 && falhas.length === 0 && "Nada esperando ação agora."}>
      {linhas.length > 0 && <ul className="-mx-2 -my-1 space-y-1">{linhas}</ul>}
      {/* A falha é dita: "nada pendente" com uma consulta caída afirmaria o que a tela não sabe. */}
      {falhas.length > 0 && <p className="mt-3 text-xs text-destructive">Não foi possível verificar: {falhas.join(", ")}.</p>}
    </CartaoDeRelatorio>
  );
}

/** Quando a fila enche. */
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
