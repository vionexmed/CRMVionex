/**
 * A fila do Início: quem ou o quê, por que está aqui e o botão que resolve. Só aparece o
 * bloco que tem algo; um bloco com zero ensinaria a passar o olho por cima dos outros.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { rotuloDaConversa, textoDaMensagem, type Conversa } from "@/components/atendimento/conversas";
import { textoDeAtraso } from "@/components/atividades/prazo";
import { TipoDeAtividade } from "@/components/atividades/TipoDeAtividade";
import { CheckCircle2, FileText, SquareKanban, User } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { useUpdateActivity } from "@/hooks/queries/useActivities";
import { useAcao } from "@/hooks/useAcao";
import { ROTULO_CANAL } from "@/lib/api/atendimento";
import { ATIVIDADE_ROTULO } from "@/lib/atividade-tipos";
import { nomeDoContato } from "@/lib/contato-formato";
import { formatarHora, formatarMoedaInteira, formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";
import { clienteDoOrcamento, codigoDoOrcamento, diasParaVencer, quandoFoiVisto, totalDe } from "@/lib/orcamento-resumo";
import { cn } from "@/lib/utils";
import {
  DIAS_PARADO, useAtividadesDoDia, useContatosNovos, useEsperandoResposta, useNegociosParados, useOrcamentosSemRetorno,
  type AtividadeDoDia, type OrcamentoSemRetorno,
} from "./useInicio";

/** Quantas linhas cada bloco mostra: o resto está a um clique, na tela do assunto. */
const LINHAS = 5;
/** As consultas param aqui: dali em diante o número é "100+", e não um total. */
const TETO = 100;

function Linha({ marca, titulo, para, motivo, urgente = false, valor, acao }: {
  marca: ReactNode; titulo: string; para: string; motivo: ReactNode; urgente?: boolean; valor?: string | null; acao?: ReactNode;
}) {
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      {marca}
      <div className="min-w-0 flex-1">
        <Link to={para} className="block max-w-full truncate rounded text-sm font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{titulo}</Link>
        <p className={cn("truncate text-xs", urgente ? "text-destructive" : "text-muted-foreground")}>{motivo}</p>
      </div>
      {valor && <span className="shrink-0 text-sm tabular-nums max-sm:hidden">{valor}</span>}
      {acao}
    </li>
  );
}

function Bloco({ titulo, total, verTodos, perigo = false, children }: { titulo: string; total: number; verTodos: string; perigo?: boolean; children: ReactNode }) {
  return (
    <section aria-label={titulo}>
      <header className="flex items-center gap-2 border-b border-border pb-2">
        <h2 className="vx-titulo-secao">{titulo}</h2>
        <span className={cn("text-sm tabular-nums", perigo ? "text-destructive" : "text-muted-foreground")}>{total >= TETO ? `${TETO}+` : formatarNumero(total)}</span>
        {total > LINHAS && <Link to={verTodos} className="ml-auto rounded text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Ver todos</Link>}
      </header>
      <ul className="divide-y divide-border/60">{children}</ul>
    </section>
  );
}

const Marca = ({ children, redonda }: { children: ReactNode; redonda?: boolean }) =>
  <span aria-hidden="true" className={cn("flex h-8 w-8 shrink-0 items-center justify-center bg-secondary text-muted-foreground [&>svg]:h-4 [&>svg]:w-4", redonda ? "rounded-full" : "rounded-md")}>{children}</span>;

const Agir = ({ para, rotulo, sobre }: { para: string; rotulo: string; sobre: string }) =>
  <Button asChild size="sm" variant="outline" className="shrink-0"><Link to={para} aria-label={`${rotulo}: ${sobre}`}>{rotulo}</Link></Button>;

function LinhaDeConversa({ c }: { c: Conversa }) {
  const nome = rotuloDaConversa(c);
  const para = `/atendimento?thread=${encodeURIComponent(c.key)}`;
  const trecho = c.canal === "email" ? c.ultimo_assunto : textoDaMensagem(c.ultima).texto;
  return <Linha marca={/^\p{L}/u.test(nome) ? <Iniciais nome={nome} /> : <Marca redonda><User /></Marca>} titulo={nome} para={para} motivo={`${ROTULO_CANAL[c.canal]} ${formatarTempoRelativo(c.ultima.created_at)}${trecho ? ` · ${trecho}` : ""}`} acao={<Agir para={para} rotulo="Responder" sobre={nome} />} />;
}

function LinhaDeAtividade({ a, atrasada }: { a: AtividadeDoDia; atrasada: boolean }) {
  const agir = useAcao();
  const { mutateAsync: atualizar } = useUpdateActivity();
  const concluir = () => agir(() => atualizar({ id: a.id, activity: { completed_at: new Date().toISOString() } }), {
    ok: "Atividade concluída", detalhe: a.title, erro: "Não foi possível concluir a atividade",
    desfazer: () => atualizar({ id: a.id, activity: { completed_at: null } }),
  });
  const sobre = a.contact ? nomeDoContato(a.contact.first_name, a.contact.last_name) : a.company?.name ?? a.deal?.title;
  const quando = atrasada ? textoDeAtraso(a.due_date!) : formatarHora(a.due_date);
  const frase = [quando.charAt(0).toUpperCase() + quando.slice(1), ATIVIDADE_ROTULO[a.type] ?? "Atividade", sobre].filter(Boolean).join(" · ");
  return (
    <Linha
      marca={<>
        <Checkbox aria-label={`Concluir ${a.title}`} title="Concluir" checked={false} onCheckedChange={() => void concluir()} className="relative shrink-0 rounded-full after:absolute after:-inset-3" />
        <TipoDeAtividade tipo={a.type} />
      </>}
      titulo={a.title} para={`/activities?id=${a.id}`} motivo={frase} urgente={atrasada}
    />
  );
}

function motivoDoOrcamento(o: OrcamentoSemRetorno): string {
  if (o.motivo === "vence") return `${diasParaVencer(o.valido_ate) === 0 ? "Vence hoje" : "Vence amanhã"}${o.visto_em ? " · o cliente já viu" : " · o cliente ainda não abriu"}`;
  if (o.motivo === "visto") return `O cliente viu ${quandoFoiVisto(o.ultima_visualizacao_em ?? o.visto_em!)} e não respondeu`;
  return `Enviado ${formatarTempoRelativo(o.enviado_em)} e ainda não aberto`;
}

export function FilaDoDia({ dono }: { dono: string | null }) {
  const conversas = useEsperandoResposta(dono);
  const atrasadas = useAtividadesDoDia("atrasadas", dono);
  const hoje = useAtividadesDoDia("hoje", dono);
  const orcamentos = useOrcamentosSemRetorno(dono);
  const novos = useContatosNovos(dono);
  const parados = useNegociosParados(dono);

  const consultas = [conversas, atrasadas, hoje, orcamentos, novos, parados];
  if (consultas.some((q) => q.isPending)) return <Carregando />;

  const falhas = [
    conversas.isError && "conversas", (atrasadas.isError || hoje.isError) && "atividades", orcamentos.isError && "orçamentos",
    novos.isError && "contatos novos", parados.isError && "negócios parados",
  ].filter(Boolean);
  const naConversa = new Set((conversas.data ?? []).map((c) => c.contact_id));
  // Quem escreveu já está em "Esperando sua resposta": a mesma pessoa em dois blocos parece duas.
  const semAtendimento = (novos.data ?? []).filter((c) => !naConversa.has(c.id));
  const daEquipe = dono ? `&responsavel=${dono}` : "";
  const vazia = !conversas.data?.length && !atrasadas.data?.length && !hoje.data?.length && !orcamentos.data?.length && !semAtendimento.length && !parados.data?.lista.length;

  return (
    <div className="flex min-w-0 flex-col gap-7">
      {/* A falha é dita: "tudo em dia" com uma consulta caída afirmaria o que a tela não sabe. */}
      {falhas.length > 0 && (
        <BarraDeMensagem tom="perigo" acao={<Button variant="outline" size="sm" onClick={() => consultas.forEach((q) => { if (q.isError) void q.refetch(); })}>Tentar de novo</Button>}>
          Não foi possível verificar: {falhas.join(", ")}.
        </BarraDeMensagem>
      )}
      {!!conversas.data?.length && (
        <Bloco titulo="Esperando sua resposta" total={conversas.data.length} verTodos="/atendimento?fila=aguardando">
          {conversas.data.slice(0, LINHAS).map((c) => <LinhaDeConversa key={c.key} c={c} />)}
        </Bloco>
      )}
      {!!hoje.data?.length && (
        <Bloco titulo="Hoje" total={hoje.data.length} verTodos={`/activities?prazo=hoje${daEquipe}`}>
          {hoje.data.slice(0, LINHAS).map((a) => <LinhaDeAtividade key={a.id} a={a} atrasada={false} />)}
        </Bloco>
      )}
      {!!atrasadas.data?.length && (
        <Bloco titulo="Atrasadas" total={atrasadas.data.length} perigo verTodos={`/activities?prazo=atrasadas${daEquipe}`}>
          {atrasadas.data.slice(0, LINHAS).map((a) => <LinhaDeAtividade key={a.id} a={a} atrasada />)}
        </Bloco>
      )}
      {!!orcamentos.data?.length && (
        <Bloco titulo="Orçamentos sem retorno" total={orcamentos.data.length} verTodos="/orcamentos?situacao=enviado">
          {orcamentos.data.slice(0, LINHAS).map((o) => {
            const nome = clienteDoOrcamento(o).nome;
            return <Linha key={o.id} marca={<Marca><FileText /></Marca>} titulo={`${nome} · ${codigoDoOrcamento(o.numero)}`} para={`/orcamentos?id=${o.id}`} motivo={motivoDoOrcamento(o)}
              urgente={o.motivo === "vence"} valor={formatarMoedaInteira(totalDe(o), o.moeda)} acao={<Agir para={`/orcamentos?id=${o.id}`} rotulo="Abrir" sobre={nome} />} />;
          })}
        </Bloco>
      )}
      {semAtendimento.length > 0 && (
        <Bloco titulo="Contatos novos sem atendimento" total={semAtendimento.length} verTodos="/contacts?estagio=lead">
          {semAtendimento.slice(0, LINHAS).map((c) => (
            <Linha key={c.id} marca={<Iniciais nome={c.nome} />} titulo={c.nome} para={`/contacts?id=${c.id}`} motivo={[`Chegou ${formatarTempoRelativo(c.desde)}`, c.empresa].filter(Boolean).join(" · ")}
              acao={<Agir para={`/contacts?id=${c.id}`} rotulo="Atender" sobre={c.nome} />} />
          ))}
        </Bloco>
      )}
      {!!parados.data?.lista.length && (
        <Bloco titulo="Negócios parados" total={parados.data.total} verTodos={`/deals?visao=list&parados=${DIAS_PARADO}`}>
          {parados.data.lista.map((d) => {
            const dias = Math.floor((Date.now() - Date.parse(d.etapa_desde)) / 86_400_000);
            return <Linha key={d.id} marca={<Marca><SquareKanban /></Marca>} titulo={d.title} para={`/deals/${d.id}`}
              motivo={[`Há ${dias} ${pluralizar(dias, "dia")}${d.stage?.name ? ` em ${d.stage.name}` : " sem avançar"}`, d.company?.name ?? (d.contact && nomeDoContato(d.contact.first_name, d.contact.last_name))].filter(Boolean).join(" · ")}
              valor={d.value ? formatarMoedaInteira(d.value, d.currency ?? undefined) : null} acao={<Agir para={`/deals/${d.id}`} rotulo="Abrir" sobre={d.title} />} />;
          })}
        </Bloco>
      )}
      {vazia && falhas.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <CheckCircle2 aria-hidden="true" className="h-8 w-8 text-success" />
          <p className="vx-titulo-secao">Tudo em dia</p>
          <p className="text-sm text-muted-foreground">Ninguém esperando resposta e nada marcado para hoje.</p>
        </div>
      )}
    </div>
  );
}

function Carregando() {
  return (
    <div role="status" aria-label="Carregando" className="space-y-3">
      <Skeleton className="h-6 w-48" />
      {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}
    </div>
  );
}
