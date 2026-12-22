/** A última fila do Início: a agenda de hoje, o que pede atenção e quem mais vendeu. */
import { Link } from "react-router-dom";
import { textoDeAtraso } from "@/components/atividades/prazo";
import { Clock, ChevronRight, FileText, MessageSquare, SquareKanban, UserPlus, type TipoIcone } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { useCriar } from "@/components/criar/criar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useUpdateActivity } from "@/hooks/queries/useActivities";
import { useAcao } from "@/hooks/useAcao";
import { ATIVIDADE_ROTULO } from "@/lib/atividade-tipos";
import { nomeDoContato } from "@/lib/contato-formato";
import { formatarHora, formatarMoedaInteira, formatarNumero, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { Carregando, Cartao, FalhaNoCartao, VazioNoCartao } from "./Cartao";
import {
  DIAS_PARADO, useAtividadesDoDia, useContatosNovos, useEsperandoResposta, useNegociosParados, useOrcamentosSemRetorno, type AtividadeDoDia,
} from "./useInicio";
import type { rankingDeVendas } from "./vendas";

/** As consultas de atividade e de contato param aqui: dali em diante o número é "100+". */
const TETO = 100;
const LINHAS = 5;

function Tarefa({ a, atrasada }: { a: AtividadeDoDia; atrasada: boolean }) {
  const agir = useAcao();
  const { mutateAsync: atualizar } = useUpdateActivity();
  const concluir = () => agir(() => atualizar({ id: a.id, activity: { completed_at: new Date().toISOString() } }), {
    ok: "Atividade concluída", detalhe: a.title, erro: "Não foi possível concluir a atividade",
    desfazer: () => atualizar({ id: a.id, activity: { completed_at: null } }),
  });
  const sobre = a.contact ? nomeDoContato(a.contact.first_name, a.contact.last_name) : a.company?.name ?? a.deal?.title;
  return (
    <li className="flex min-h-12 items-center gap-3 py-2">
      <Checkbox aria-label={`Concluir ${a.title}`} title="Concluir" checked={false} onCheckedChange={() => void concluir()} className="relative shrink-0 rounded-full after:absolute after:-inset-3" />
      <span className="min-w-0 flex-1">
        <Link to={`/activities?id=${a.id}`} className="block truncate rounded text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{a.title}</Link>
        <span className="block truncate text-xs text-muted-foreground">{[ATIVIDADE_ROTULO[a.type] ?? "Atividade", sobre].filter(Boolean).join(" · ")}</span>
      </span>
      <span className={cn("shrink-0 text-xs tabular-nums", atrasada ? "text-destructive" : "text-muted-foreground")}>{atrasada ? textoDeAtraso(a.due_date!) : formatarHora(a.due_date)}</span>
    </li>
  );
}

export function Agenda({ dono, className }: { dono: string | null; className?: string }) {
  const criar = useCriar();
  const hoje = useAtividadesDoDia("hoje", dono);
  const atrasadas = useAtividadesDoDia("atrasadas", dono);
  // O que ainda vai acontecer hoje primeiro: uma pilha de atrasadas esconderia a reunião das 15h.
  const linhas = [...(hoje.data ?? []).map((a) => ({ a, atrasada: false })), ...(atrasadas.data ?? []).map((a) => ({ a, atrasada: true }))];
  return (
    <Cartao titulo="Hoje" para={`/activities${dono ? `?responsavel=${dono}` : ""}`} className={className}>
      {hoje.isPending || atrasadas.isPending ? <Carregando />
        : hoje.isError || atrasadas.isError ? <FalhaNoCartao tentar={() => { void hoje.refetch(); void atrasadas.refetch(); }} />
        : linhas.length === 0 ? (
          <VazioNoCartao titulo="Nada para hoje" acao={<Button size="sm" variant="outline" onClick={() => criar({ tipo: "atividade" })}>Nova atividade</Button>}>Agende uma ligação, reunião ou tarefa.</VazioNoCartao>
        ) : <ul className="-my-2 divide-y divide-border/60">{linhas.slice(0, LINHAS).map(({ a, atrasada }) => <Tarefa key={a.id} a={a} atrasada={atrasada} />)}</ul>}
    </Cartao>
  );
}

export function Atencao({ dono, className }: { dono: string | null; className?: string }) {
  const conversas = useEsperandoResposta(dono);
  const novos = useContatosNovos(dono);
  const orcamentos = useOrcamentosSemRetorno(dono);
  const parados = useNegociosParados(dono);
  const atrasadas = useAtividadesDoDia("atrasadas", dono);
  const consultas = [conversas, novos, orcamentos, parados, atrasadas];
  const daPessoa = dono ? `&responsavel=${dono}` : "";
  const itens: { Icone: TipoIcone; rotulo: string; total: number; para: string }[] = [
    { Icone: MessageSquare, rotulo: "Conversas esperando resposta", total: conversas.data?.length ?? 0, para: "/atendimento?fila=aguardando" },
    { Icone: UserPlus, rotulo: "Contatos novos sem atendimento", total: novos.data?.length ?? 0, para: "/contacts?estagio=lead" },
    { Icone: FileText, rotulo: "Orçamentos sem retorno", total: orcamentos.data?.length ?? 0, para: "/orcamentos?situacao=enviado" },
    { Icone: SquareKanban, rotulo: `Negócios parados há ${DIAS_PARADO}+ dias`, total: parados.data ?? 0, para: `/deals?visao=list&parados=${DIAS_PARADO}` },
    { Icone: Clock, rotulo: "Atividades atrasadas", total: atrasadas.data?.length ?? 0, para: `/activities?prazo=atrasadas${daPessoa}` },
  ].filter((i) => i.total > 0);
  const falhou = consultas.some((q) => q.isError);
  return (
    <Cartao titulo="Precisa de atenção" className={className}>
      {consultas.some((q) => q.isPending) ? <Carregando /> : (
        <>
          {itens.length > 0 && (
            <ul className="-my-1 divide-y divide-border/60">
              {itens.map(({ Icone, rotulo, total, para }) => (
                <li key={para}>
                  <Link to={para} className="-mx-2 flex min-h-12 items-center gap-3 rounded-md px-2 text-sm transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Icone aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{rotulo}</span>
                    <span className="font-semibold tabular-nums">{total >= TETO ? `${TETO}+` : formatarNumero(total)}</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {/* "Tudo em dia" com uma consulta caída afirmaria o que a tela não sabe. */}
          {falhou ? <FalhaNoCartao tentar={() => consultas.forEach((q) => { if (q.isError) void q.refetch(); })} />
            : itens.length === 0 && <VazioNoCartao titulo="Tudo em dia">Ninguém esperando resposta e nada atrasado.</VazioNoCartao>}
        </>
      )}
    </Cartao>
  );
}

export function Ranking({ pessoas, className }: { pessoas: ReturnType<typeof rankingDeVendas>; className?: string }) {
  const maior = Math.max(1, ...pessoas.map((p) => p.total));
  return (
    <Cartao titulo="Quem mais vendeu" para="/reports?aba=sales" rotuloDoLink="Relatório" className={className}>
      {pessoas.length === 0 ? <VazioNoCartao titulo="Nenhuma venda no período">O primeiro negócio ganho abre o ranking.</VazioNoCartao> : (
        <ol className="space-y-4">
          {pessoas.slice(0, LINHAS).map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <Iniciais nome={p.nome} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-semibold">{p.nome}</span>
                  <span className="shrink-0 tabular-nums">{formatarMoedaInteira(p.total)}<span className="text-xs text-muted-foreground"> · {formatarNumero(p.quantidade)} {pluralizar(p.quantidade, "venda")}</span></span>
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary"><span className="block h-full rounded-full bg-primary-fill" style={{ width: `${(p.total / maior) * 100}%` }} /></span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Cartao>
  );
}
