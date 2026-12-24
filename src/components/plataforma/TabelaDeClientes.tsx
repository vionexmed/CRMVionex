import { SortHeader } from "@/components/layout/SortHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { nomeDaEmpresa, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarNumero, formatarTempoRelativo } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";
import { cn } from "@/lib/utils";
import { MarcaDaCliente } from "./MarcaDaCliente";
import { SituacaoDaEmpresa } from "./SituacaoDaEmpresa";
import { ResumoDoCadastro } from "./VisaoGeral";

export type Coluna = "nome" | "origem" | "contatos" | "mensagens" | "ia" | "ultimo_acesso" | "criada_em";

export function TabelaDeClientes({ empresas, aberta, aoAbrir, sortKey, sortDir, onOrdenar }: {
  empresas: EmpresaCliente[]; aberta: string | null | undefined; aoAbrir: (id: string) => void; sortKey: Coluna; sortDir: "asc" | "desc"; onOrdenar: (c: Coluna) => void;
}) {
  const cabecalho = (campo: Coluna, rotulo: string) => <SortHeader rotulo={rotulo} campo={campo} sortKey={sortKey} sortDir={sortDir} onToggle={onOrdenar} />;
  return (
    <div className="vx-table">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{cabecalho("nome", "Empresa")}</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead className="vx-col-folga hidden xl:table-cell">{cabecalho("origem", "Veio de")}</TableHead>
            <TableHead className="hidden sm:table-cell">{cabecalho("ultimo_acesso", "Último acesso")}</TableHead>
            <TableHead className="hidden md:table-cell">{cabecalho("contatos", "Contatos")}</TableHead>
            <TableHead className="vx-col-folga hidden lg:table-cell">{cabecalho("mensagens", "Mensagens em 30 dias")}</TableHead>
            <TableHead className="vx-col-folga hidden lg:table-cell">{cabecalho("ia", "Uso da IA no mês")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {empresas.map((e) => (
            <TableRow key={e.id} aria-current={e.id === aberta || undefined} className={cn("cursor-pointer", e.id === aberta && "vx-linha-aberta")} onClick={() => aoAbrir(e.id)}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <MarcaDaCliente empresa={e} tamanho="sm" />
                  <div className="min-w-0 max-sm:max-w-[11rem]">
                    <button type="button" className="rounded text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{nomeDaEmpresa(e)}</button>
                    <ResumoDoCadastro empresa={e} />
                  </div>
                </div>
              </TableCell>
              <TableCell><SituacaoDaEmpresa empresa={e} /></TableCell>
              <TableCell className="vx-col-folga hidden max-w-[12rem] xl:table-cell">
                <p className="truncate">{nomeDaOrigem(e.origem)}</p>
                {e.origem?.utm_campaign && <p className="truncate text-xs text-muted-foreground">{e.origem.utm_campaign}</p>}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{e.ultimo_acesso ? formatarTempoRelativo(e.ultimo_acesso) : "Nunca entrou"}</TableCell>
              <TableCell className="hidden tabular-nums md:table-cell">{e.contatos ? formatarNumero(e.contatos) : ""}</TableCell>
              <TableCell className="vx-col-folga hidden tabular-nums lg:table-cell">{e.mensagens ? formatarNumero(e.mensagens) : ""}</TableCell>
              <TableCell className="vx-col-folga hidden tabular-nums lg:table-cell">
                {!e.ia ? <span className="text-muted-foreground">Sem IA</span> : e.usou_sugestoes + e.usou_agente > 0 ? formatarNumero(e.usou_sugestoes + e.usou_agente) : ""}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
