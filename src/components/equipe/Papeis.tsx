import { Check } from "@/components/icones";
import { PAPEIS, PERMISSOES } from "@/components/equipe/papeis";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function Papeis() {
  return (
    <div className="space-y-3">
      <div className="vx-table">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>O que pode fazer</TableHead>
              {PAPEIS.map((p) => <TableHead key={p.valor} className="w-32 text-center">{p.rotulo}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {PERMISSOES.map((r) => (
              <TableRow key={r.oQue}>
                <TableCell className="whitespace-normal">{r.oQue}</TableCell>
                {PAPEIS.map((p) => (
                  <TableCell key={p.valor} className="text-center">
                    {r.quem.includes(p.valor)
                      ? <><Check aria-hidden="true" className="mx-auto h-4 w-4 text-primary" /><span className="sr-only">Sim</span></>
                      : <><span aria-hidden="true" className="text-muted-foreground">—</span><span className="sr-only">Não</span></>}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-sm text-muted-foreground">
        A equipe inteira vê os mesmos contatos, negócios e conversas; o responsável serve para saber de quem é e para filtrar. Senhas e
        chaves de integração não aparecem para ninguém.
      </p>
    </div>
  );
}
