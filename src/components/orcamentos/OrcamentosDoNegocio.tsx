import { comLicenca } from "@/lib/ficha-aberta";
import { useState } from "react";
import { Plus } from "@/components/icones";
import { ErrorState } from "@/components/layout/EstadoDaLista";
import { LinhaDeOrcamento } from "@/components/orcamentos/LinhaDeOrcamento";
import { PainelDeOrcamento } from "@/components/orcamentos/PainelDeOrcamento";
import { useAcoesDeOrcamento } from "@/components/orcamentos/useAcoesDeOrcamento";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrcamentosDoNegocio } from "@/hooks/queries/useOrcamentos";

/** Os orçamentos de um negócio, com a mesma linha e a mesma gaveta da página de Orçamentos. */
export function OrcamentosDoNegocio({ dealId, contactId }: { dealId: string; contactId: string | null }) {
  const { data: orcamentos = [], isLoading, isError, refetch } = useOrcamentosDoNegocio(dealId);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const acoes = useAcoesDeOrcamento({ dealId, contactId, aoCriar: setAbertoId, aoExcluir: () => setAbertoId(null) });

  return (
    <Card>
      <CardHeader>
        <div className="flex min-h-7 items-center justify-between gap-2">
          <CardTitle>
            Orçamentos
            {orcamentos.length > 0 && <span className="ml-1.5 text-sm font-normal tabular-nums text-muted-foreground">{orcamentos.length}</span>}
          </CardTitle>
          <Button variant="ghost" size="sm" className="-mr-2" onClick={() => acoes.novo()}><Plus aria-hidden="true" />Novo</Button>
        </div>
      </CardHeader>
      {isLoading ? (
        <CardContent><Skeleton className="h-10 rounded-md" /></CardContent>
      ) : isError ? (
        <ErrorState descricao="" onTentarNovamente={() => void refetch()} className="py-4" />
      ) : orcamentos.length === 0 ? (
        <CardContent><p className="text-sm text-muted-foreground">Nenhum orçamento ainda.</p></CardContent>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {orcamentos.map((o) => <LinhaDeOrcamento key={o.id} orcamento={o} aoAbrir={() => comLicenca(() => setAbertoId(o.id))} noNegocio />)}
        </ul>
      )}

      <PainelDeOrcamento orcamento={orcamentos.find((o) => o.id === abertoId) ?? null} acoes={acoes} aoFechar={() => setAbertoId(null)} noNegocio />
      {acoes.dialogos}
    </Card>
  );
}
