import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CaixaDeSelecao } from "@/components/padrao";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Trophy, XCircle, Trash2 } from "@/components/icones";
import type { DealWithRelations } from "@/lib/api/deals";
import type { Database } from "@/integrations/supabase/types";
import { SortHeader } from "@/components/layout/SortHeader";
import { formatarData, formatarMoeda, lerData } from "@/lib/formato";
import type { OrdemDoFunil, Sentido } from "@/lib/ordem-de-negocios";
import { chanceDoNegocio } from "@/lib/previsao";
import { SeloDeNegocio } from "@/components/crm/SeloDeNegocio";
import { BarraDeSelecao } from "@/components/layout/BarraDeAcoes";
import { Iniciais } from "@/components/layout/ListaV1";
import { corDaEtapa, etapasEmOrdem } from "@/components/negocios/sinais";
import { cn, indexarPorId } from "@/lib/utils";

type Stage = Database["public"]["Tables"]["pipeline_stages"]["Row"];

interface DealsListProps {
  deals: DealWithRelations[];
  stages: Stage[];
  selectedDeals: Set<string>;
  onSelectionChange: (s: Set<string>) => void;
  onDealClick: (d: DealWithRelations) => void;
  onBatchAction: (action: "won" | "lost" | "delete") => void;
  /** Exclusão em lote é restrita a admin/owner */
  canDelete?: boolean;
  /**
   * A ordem que o SERVIDOR aplicou. Os cabeçalhos pedem outra em vez de reordenar as
   * linhas à vista: numa lista paginada, o "maior valor" seria só o maior da página.
   */
  ordem: OrdemDoFunil;
  sentido: Sentido;
  onOrdenar: (o: OrdemDoFunil) => void;
}

export function DealsList({
  deals, stages, selectedDeals, onSelectionChange, onDealClick, onBatchAction,
  canDelete = true, ordem, sentido, onOrdenar,
}: DealsListProps) {
  const { pathname, search } = useLocation();
  const cabecalho = (rotulo: string, campo: OrdemDoFunil) => (
    <SortHeader rotulo={rotulo} campo={campo} sortKey={ordem} sortDir={sentido} onToggle={onOrdenar} />
  );

  const allSelected = deals.length > 0 && deals.every((d) => selectedDeals.has(d.id));
  const toggleAll = () => {
    if (allSelected) onSelectionChange(new Set());
    else onSelectionChange(new Set(deals.map((d) => d.id)));
  };
  const toggleOne = (id: string) => {
    const next = new Set(selectedDeals);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  };

  /**
   * Nome e cor de cada etapa, indexados uma vez. A cor é a da POSIÇÃO no funil
   * dela (a mesma do ponto do quadro), e por isso a ordem é contada dentro do
   * funil de cada etapa, não na lista misturada de todos os funis.
   */
  const porEtapa = useMemo(() => indexarPorId(stages), [stages]);
  const etapaPorId = useMemo(() => {
    const porFunil = new Map<string, Stage[]>();
    for (const e of stages) porFunil.set(e.pipeline_id, [...(porFunil.get(e.pipeline_id) ?? []), e]);
    const mapa = new Map<string, { nome: string; classe: string }>();
    for (const lista of porFunil.values()) {
      const ordenadas = etapasEmOrdem(lista);
      ordenadas.forEach((e, i) => mapa.set(e.id, { nome: e.name, classe: corDaEtapa(i, ordenadas.length) }));
    }
    return mapa;
  }, [stages]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {selectedDeals.size > 0 && (
        <BarraDeSelecao
          quantidade={selectedDeals.size}
          substantivo="negócio"
          substantivoPlural="negócios"
          onLimpar={() => onSelectionChange(new Set())}
        >
          <Button size="sm" variant="outline" onClick={() => onBatchAction("won")}>
            <Trophy className="text-success" />Ganhos
          </Button>
          <Button size="sm" variant="outline" onClick={() => onBatchAction("lost")}>
            <XCircle className="text-destructive" />Perdidos
          </Button>
          {canDelete && (
            <Button size="sm" variant="destructive" onClick={() => onBatchAction("delete")}>
              <Trash2 />Excluir
            </Button>
          )}
        </BarraDeSelecao>
      )}

      <div data-rolagem="tabela" className="vx-table min-h-0 overflow-auto" data-selecionando={selectedDeals.size > 0 || undefined}>
        <Table containerClassName="overflow-visible">
          <TableHeader className="sticky top-0 z-10 bg-card">
            <TableRow>
              <TableHead className="w-10">
                <CaixaDeSelecao cabecalho rotulo="Selecionar todos" estado={allSelected ? true : selectedDeals.size > 0 ? "parcial" : false} onChange={toggleAll} />
              </TableHead>
              <TableHead>{cabecalho("Negócio", "titulo")}</TableHead>
              <TableHead className="hidden sm:table-cell">{cabecalho("Valor", "valor")}</TableHead>
              <TableHead className="hidden md:table-cell">Etapa</TableHead>
              <TableHead className="hidden lg:table-cell">Chance</TableHead>
              <TableHead className="hidden sm:table-cell">{cabecalho("Fechamento", "fechamento")}</TableHead>
              <TableHead className="hidden sm:table-cell">{cabecalho("Situação", "situacao")}</TableHead>
              <TableHead className="hidden lg:table-cell">Responsável</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deals.map((deal) => {
              const chance = chanceDoNegocio(deal, porEtapa);
              // Prazo só pesa em negócio ABERTO: num ganho, a data é a do fechamento.
              const diasAteFechar = deal.close_date && (deal.status ?? "open") === "open"
                ? Math.ceil((lerData(deal.close_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                : null;
              const vencido = diasAteFechar !== null && diasAteFechar < 0;
              const perto = diasAteFechar !== null && diasAteFechar >= 0 && diasAteFechar < 7;

              return (
                <TableRow key={deal.id} data-state={selectedDeals.has(deal.id) ? "selected" : undefined} className="cursor-pointer" onClick={() => onDealClick(deal)}>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <CaixaDeSelecao rotulo={`Selecionar ${deal.title}`} estado={selectedDeals.has(deal.id)} onChange={() => toggleOne(deal.id)} />
                  </TableCell>
                  <TableCell className="max-sm:w-full max-sm:max-w-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Iniciais
                        nome={deal.company?.name || deal.title}
                        forma={deal.company ? "empresa" : "pessoa"}
                      />
                      <div className="min-w-0 flex-1">
                        <Link to={`/deals/${deal.id}`} state={{ voltar: pathname + search }} onClick={(e) => e.stopPropagation()}
                          className="block truncate rounded font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {deal.title}
                        </Link>
                        {deal.company && deal.company.name !== deal.title && <p className="truncate text-xs text-muted-foreground">{deal.company.name}</p>}
                      </div>
                      {/* No celular só cabe uma coluna: valor e etapa vêm para a linha do nome. */}
                      <div className="shrink-0 text-right sm:hidden">
                        <p className="font-semibold tabular-nums">{formatarMoeda(Number(deal.value) || 0, deal.currency || "BRL")}</p>
                        <p className="text-xs text-muted-foreground">
                          {deal.status === "won" ? "Ganho" : deal.status === "lost" ? "Perdido" : (deal.stage_id && etapaPorId.get(deal.stage_id)?.nome) || "Sem etapa"}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  {/* Valor em cor de texto, não de marca: numa coluna inteira
                      de valores, a cor de destaque competia com o título. */}
                  <TableCell className="hidden whitespace-nowrap font-semibold tabular-nums text-foreground sm:table-cell">
                    {formatarMoeda(Number(deal.value) || 0, deal.currency || "BRL")}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {(() => {
                      const etapa = deal.stage_id ? etapaPorId.get(deal.stage_id) : undefined;
                      return etapa ? (
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", etapa.classe)} />
                          {etapa.nome}
                        </span>
                      ) : <span className="text-muted-foreground">—</span>;
                    })()}
                  </TableCell>
                  <TableCell className="hidden tabular-nums text-muted-foreground lg:table-cell" title={chance > 0 && !Number(deal.probability) ? "Chance da etapa" : undefined}>
                    {chance > 0 ? `${chance}%` : "—"}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {deal.close_date ? (
                      <span
                        title={vencido ? "A previsão de fechamento já passou" : perto ? "Fecha nos próximos 7 dias" : undefined}
                        className={cn("whitespace-nowrap tabular-nums", vencido ? "font-semibold text-destructive" : perto ? "font-semibold text-warning" : "text-muted-foreground")}
                      >
                        {formatarData(deal.close_date)}
                      </span>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {/* Aberto é o estado PADRÃO e fica neutro: cor só para Ganho e Perdido. */}
                    <SeloDeNegocio status={deal.status} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {/* O dono vem resolvido por useMembers() em Deals.tsx: não
                        existe FK de deals para profiles. */}
                    {deal.owner ? (
                      <div className="flex items-center gap-2">
                        <Iniciais nome={deal.owner.name} tamanho="sm" destaque />
                        <span className="truncate">{deal.owner.name}</span>
                      </div>
                    ) : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                </TableRow>
              );
            })}
            {deals.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  Nenhum negócio encontrado
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
