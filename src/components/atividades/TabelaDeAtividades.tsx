import { Fragment } from "react";
import { Link, useLocation } from "react-router-dom";
import { Building2, CalendarClock, Check, Edit2, RotateCcw, Trash2 } from "@/components/icones";
import { TipoDeAtividade } from "@/components/atividades/TipoDeAtividade";
import { ehHistorico, estaAtrasada, grupoDoPrazo, ROTULO_DO_GRUPO, type Grupo, type Prazo } from "@/components/atividades/filtros";
import { textoDeAtraso } from "@/components/atividades/prazo";
import { ResponsavelCelula } from "@/components/clientes/CelulasDeCliente";
import { CaixaDeSelecao, MenuDeLinha } from "@/components/padrao";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Activity } from "@/lib/api/activities";
import { formatarDataCurta, formatarDataHora, formatarHora, formatarNumero } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { useAosPoucos } from "@/hooks/useAosPoucos";

/** A atividade com os nomes já resolvidos: a tabela não procura nada. */
export type LinhaDeAtividade = { atividade: Activity; contato: string | null; empresa: string | null; negocio: string | null };

const COLUNAS = 8;

export function TabelaDeAtividades({ linhas, prazo, totais, membros, selecionadas, onSelecionar, onSelecionarTodas, onConcluir, onAbrir, onAdiar, onExcluir }: {
  linhas: LinhaDeAtividade[];
  prazo: Prazo;
  /** Quantas há em cada bloco de "Para fazer". */
  totais: Partial<Record<Grupo, number>>;
  membros: React.ComponentProps<typeof ResponsavelCelula>["membros"];
  selecionadas: Set<string>;
  onSelecionar: (id: string) => void;
  onSelecionarTodas: () => void;
  /** Conclui a pendente e reabre a concluída. */
  onConcluir: (a: Activity) => void;
  onAbrir: (a: Activity) => void;
  onAdiar: (a: Activity) => void;
  onExcluir: (a: Activity) => void;
}) {
  const { pathname, search } = useLocation();
  const todas = linhas.length > 0 && linhas.every((l) => selecionadas.has(l.atividade.id));
  /** Só "Para fazer" mistura atrasada, hoje e sem prazo: nas outras o título já diz. */
  const agrupar = prazo === "fazer";

  const { quantos, fim, falta } = useAosPoucos<HTMLTableRowElement>(linhas.length, 20);
  return (
    <div data-rolagem="tabela" className="vx-table min-h-0 overflow-auto" data-selecionando={selecionadas.size > 0 || undefined}>
      <Table containerClassName="overflow-visible">
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead className="hidden w-12 sm:table-cell">
              <CaixaDeSelecao cabecalho rotulo="Selecionar todas" estado={todas ? true : selecionadas.size > 0 ? "parcial" : false} onChange={onSelecionarTodas} />
            </TableHead>
            <TableHead className="w-10 pr-0"><span className="sr-only">Concluir</span></TableHead>
            <TableHead>Atividade</TableHead>
            <TableHead className="hidden md:table-cell">Contato</TableHead>
            <TableHead className="hidden xl:table-cell">Negócio</TableHead>
            <TableHead className="hidden w-[150px] sm:table-cell">{prazo === "concluidas" ? "Concluída em" : ehHistorico(prazo) ? "Data" : "Prazo"}</TableHead>
            <TableHead className="hidden w-[150px] lg:table-cell">Responsável</TableHead>
            <TableHead className="w-12"><span className="sr-only">Ações</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.slice(0, quantos).map(({ atividade: a, contato, empresa, negocio }, i) => {
            const grupo = agrupar ? grupoDoPrazo(a) : null;
            const abreGrupo = grupo && (i === 0 || grupoDoPrazo(linhas[i - 1].atividade) !== grupo);
            const quem = contato ?? empresa;
            return (
              <Fragment key={a.id}>
                {abreGrupo && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={COLUNAS} className={cn("h-11 py-0 pt-3 font-semibold", grupo === "atrasadas" && "text-destructive")}>
                      {ROTULO_DO_GRUPO[grupo]}<span className="ml-2 font-normal tabular-nums">{formatarNumero(totais[grupo])}</span>
                    </TableCell>
                  </TableRow>
                )}
                <TableRow data-state={selecionadas.has(a.id) ? "selected" : undefined} className="cursor-pointer" onClick={() => onAbrir(a)}>
                  <TableCell className="hidden sm:table-cell" onClick={(e) => e.stopPropagation()}>
                    <CaixaDeSelecao rotulo={`Selecionar ${a.title}`} estado={selecionadas.has(a.id)} onChange={() => onSelecionar(a.id)} />
                  </TableCell>
                  <TableCell className="pr-0" onClick={(e) => e.stopPropagation()}>
                    {/* CÍRCULO, e não outra caixa: duas caixas iguais lado a lado (selecionar e
                        concluir) faziam concluir por engano. */}
                    <Checkbox
                      aria-label={`${a.completed_at ? "Reabrir" : "Concluir"} ${a.title}`}
                      title={a.completed_at ? "Reabrir" : "Concluir"}
                      checked={!!a.completed_at}
                      onCheckedChange={() => onConcluir(a)}
                      className="relative block rounded-full after:absolute after:-inset-2 max-md:after:-inset-3.5"
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-3">
                      <TipoDeAtividade tipo={a.type} />
                      <div className="min-w-0">
                        {/* Botão, e não só a linha clicável: é por ele que o teclado abre a atividade. */}
                        <button
                          type="button"
                          className={cn(
                            "block max-w-full truncate rounded text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            a.completed_at && "font-normal text-muted-foreground line-through",
                          )}
                        >
                          {a.title}
                        </button>
                        <p className="truncate text-xs text-muted-foreground md:hidden">
                          <span className="sm:hidden"><Quando atividade={a} emLinha /></span>
                          {quem && <><span className="sm:hidden"> · </span>{quem}</>}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {quem ? (
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-1.5">
                          {!contato && <Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />}
                          <span className="truncate">{quem}</span>
                        </p>
                        {contato && empresa && <p className="truncate text-xs text-muted-foreground">{empresa}</p>}
                      </div>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    {negocio && a.deal_id ? (
                      <Link
                        to={`/deals/${a.deal_id}`} state={{ voltar: pathname + search }} title={negocio} onClick={(e) => e.stopPropagation()}
                        className="block max-w-[260px] truncate rounded hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {negocio}
                      </Link>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap sm:table-cell"><Quando atividade={a} historico={ehHistorico(prazo)} /></TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <ResponsavelCelula ownerId={a.user_id} membros={membros} rotuloDe={`Responsável por ${a.title}`} />
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <MenuDeLinha
                      rotulo={`Ações de ${a.title}`}
                      acoes={[
                        { rotulo: "Editar", icone: <Edit2 aria-hidden="true" />, onSelect: () => onAbrir(a) },
                        a.completed_at
                          ? { rotulo: "Reabrir", icone: <RotateCcw aria-hidden="true" />, onSelect: () => onConcluir(a) }
                          : { rotulo: "Concluir", icone: <Check aria-hidden="true" />, onSelect: () => onConcluir(a) },
                        ...(a.completed_at ? [] : [{ rotulo: "Adiar para amanhã", icone: <CalendarClock aria-hidden="true" />, onSelect: () => onAdiar(a) }]),
                        { rotulo: "Excluir", icone: <Trash2 aria-hidden="true" />, onSelect: () => onExcluir(a), destrutiva: true },
                      ]}
                    />
                  </TableCell>
                </TableRow>
              </Fragment>
            );
          })}
          {falta && <tr ref={fim} aria-hidden="true" />}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * A data que interessa: quando foi concluída, quando vence ou, sem as duas, quando foi
 * registrada. No histórico é sempre a do fato, que é por onde a lista está ordenada.
 */
function Quando({ atividade: a, historico = false, emLinha = false }: { atividade: Activity; historico?: boolean; emLinha?: boolean }) {
  const feita = a.completed_at;
  const instante = feita ?? (historico ? a.created_at : a.due_date);
  if (!instante) return <span className="text-muted-foreground">Sem prazo</span>;
  const atrasada = !historico && estaAtrasada(a);
  const titulo = feita ? "Concluída em" : historico ? "Registrada em" : "Vence em";
  if (emLinha) {
    return <span className={cn(atrasada && "text-destructive")}>{atrasada ? textoDeAtraso(instante) : formatarDataCurta(instante)}</span>;
  }
  return (
    <span title={`${titulo} ${formatarDataHora(instante)}`} className="block tabular-nums">
      <span className="block">{formatarDataCurta(instante)}, {formatarHora(instante)}</span>
      {atrasada && <span className="block text-xs text-destructive first-letter:uppercase">{textoDeAtraso(instante)}</span>}
    </span>
  );
}
