import type { ComponentProps } from "react";
import { ResponsavelCelula } from "@/components/clientes/CelulasDeCliente";
import { SortHeader, type SortDir } from "@/components/layout/SortHeader";
import { SeloDeOrcamento } from "@/components/orcamentos/SeloDeOrcamento";
import { MenuDeLinha, type AcaoDeLinha } from "@/components/padrao";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { formatarDataCurta, formatarMoeda } from "@/lib/formato";
import {
  clienteDoOrcamento, codigoDoOrcamento, diasParaVencer, situacaoDe, totalDe, type OrdemDeOrcamento,
} from "@/lib/orcamento-resumo";
import { cn } from "@/lib/utils";

/** A lista de orçamentos no computador; no celular quem mostra é a `LinhaDeOrcamento`. */
export function TabelaDeOrcamentos({ orcamentos, abertoId, membros, ordem, sentido, onOrdenar, aoAbrir, acoesDe }: {
  orcamentos: OrcamentoComRelacoes[];
  abertoId: string | null;
  membros: ComponentProps<typeof ResponsavelCelula>["membros"];
  ordem: OrdemDeOrcamento;
  sentido: SortDir;
  onOrdenar: (campo: OrdemDeOrcamento) => void;
  aoAbrir: (o: OrcamentoComRelacoes) => void;
  acoesDe: (o: OrcamentoComRelacoes) => AcaoDeLinha[];
}) {
  const cabecalho = (campo: OrdemDeOrcamento, rotulo: string, className?: string) => (
    <SortHeader rotulo={rotulo} campo={campo} sortKey={ordem} sortDir={sentido} onToggle={onOrdenar} className={className} />
  );
  return (
    <div className="vx-table min-h-0 overflow-auto">
      <Table containerClassName="overflow-visible">
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead className="w-[110px]">{cabecalho("numero", "Número")}</TableHead>
            <TableHead className="vx-col-elastica">{cabecalho("cliente", "Cliente")}</TableHead>
            <TableHead className="vx-col-folga hidden xl:table-cell">Título</TableHead>
            <TableHead className="w-[150px]">Situação</TableHead>
            <TableHead className="vx-col-folga hidden w-[120px] lg:table-cell">{cabecalho("validade", "Validade")}</TableHead>
            <TableHead className="vx-col-folga hidden w-[150px] lg:table-cell">Responsável</TableHead>
            <TableHead className="w-[140px] text-right">{cabecalho("valor", "Valor", "flex-row-reverse")}</TableHead>
            <TableHead className="vx-col-folga w-12"><span className="sr-only">Ações</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orcamentos.map((o) => {
            const { nome, apoio } = clienteDoOrcamento(o);
            const codigo = codigoDoOrcamento(o.numero);
            const situacao = situacaoDe(o);
            const dias = diasParaVencer(o.valido_ate);
            const pedeAtencao = dias !== null && (situacao === "enviado" ? dias <= 2 : situacao === "rascunho" && dias < 0);
            return (
              <TableRow key={o.id} aria-current={o.id === abertoId || undefined} className={cn("cursor-pointer", o.id === abertoId && "vx-linha-aberta")} onClick={() => aoAbrir(o)}>
                <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">{codigo}</TableCell>
                <TableCell className="vx-col-elastica">
                  {/* Botão, e não só a linha clicável: é por ele que o teclado abre o orçamento. */}
                  <button type="button" aria-label={`Abrir ${codigo}, ${nome}`} className="block max-w-full truncate rounded text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{nome}</button>
                  {apoio !== "—" && <p className="truncate text-xs text-muted-foreground xl:hidden">{apoio}</p>}
                </TableCell>
                <TableCell className="vx-col-folga hidden xl:table-cell"><span className="block max-w-[360px] truncate">{o.titulo || <span className="text-muted-foreground">—</span>}</span></TableCell>
                <TableCell><SeloDeOrcamento orcamento={o} /></TableCell>
                <TableCell className={cn("vx-col-folga hidden whitespace-nowrap tabular-nums lg:table-cell", pedeAtencao ? "text-warning" : !o.valido_ate && "text-muted-foreground")}>
                  {o.valido_ate ? formatarDataCurta(o.valido_ate) : "—"}
                </TableCell>
                <TableCell className="vx-col-folga hidden lg:table-cell"><ResponsavelCelula ownerId={o.owner_id} membros={membros} rotuloDe={`Responsável por ${codigo}`} /></TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">{formatarMoeda(totalDe(o), o.moeda)}</TableCell>
                <TableCell className="vx-col-folga" onClick={(e) => e.stopPropagation()}><MenuDeLinha rotulo={`Ações de ${codigo}`} acoes={acoesDe(o)} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
