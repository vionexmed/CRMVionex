import { AlertCircle, Sparkles, X } from "@/components/icones";
import { useCriar } from "@/components/criar/criar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Jeito } from "@/lib/api/assistente";
import type { Conversa } from "./conversas";
import type { AjudaDaConversa } from "./useAjudaDaIa";

const AJUSTES: { jeito: Jeito; rotulo: string }[] = [
  { jeito: "outra", rotulo: "Outra versão" }, { jeito: "curta", rotulo: "Mais curta" }, { jeito: "formal", rotulo: "Mais formal" },
];

/** O que a IA entendeu da conversa, em cima do campo. A resposta dela já está no campo, para revisar. */
export function AjudaDaIa({ conversa, ajuda: { pedindo, ajuda, erro, colocada, pedir, usar, desfazer, fechar } }: { conversa: Conversa; ajuda: AjudaDaConversa }) {
  const criar = useCriar();
  if (!pedindo && !ajuda && !erro) return null;
  return (
    <section aria-label="Ajuda da IA" aria-busy={!!pedindo} data-lendo={!!pedindo || undefined} className="vx-ia mb-4 mt-2 rounded-lg text-sm">
      <div className="vx-ia-miolo p-3">
      <div className="flex items-start gap-2.5">
        {erro ? <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-destructive" /> : <Sparkles aria-hidden="true" filled className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
        <div className="min-w-0 flex-1 space-y-1.5">
          {erro ? <p role="alert">{erro}</p>
            : ajuda ? <p role="status">{pedindo ? "Reescrevendo…" : ajuda.resumo || "Resposta pronta para revisar."}</p>
            : <div role="status" aria-label="Lendo a conversa" className="space-y-1.5"><p className="text-muted-foreground">Lendo a conversa…</p><Skeleton className="h-3 w-4/5" /></div>}
          {!pedindo && !!ajuda?.confirmar.length && (
            <p className="text-warning"><span className="font-semibold">Confira antes:</span> {ajuda.confirmar.join(", ")}</p>
          )}
          {!pedindo && ajuda?.proximo_passo && (
            <div className="-my-1.5 flex flex-wrap items-center gap-x-2">
              <p className="min-w-0"><span className="font-semibold">Próximo passo:</span> {ajuda.proximo_passo}</p>
              <Button variant="link" size="sm" className="px-0" onClick={() => criar({ tipo: "atividade", atividade: "task", titulo: ajuda.proximo_passo, contato: conversa.contact_id, negocio: conversa.deal_id })}>Criar atividade</Button>
            </div>
          )}
        </div>
        <Button variant="ghost" size="icon" className="-mr-1.5 -mt-1.5 shrink-0 max-md:h-11 max-md:w-11" aria-label="Fechar a ajuda da IA" onClick={fechar}><X aria-hidden="true" /></Button>
      </div>
      {ajuda && !erro && (
        <div className="-ml-1 mt-2 flex flex-wrap gap-1">
          {colocada === null && !pedindo
            ? <Button size="sm" onClick={usar}>Usar a resposta da IA</Button>
            : <>
              {AJUSTES.map((a) => <Button key={a.jeito} variant="ghost" size="sm" disabled={!!pedindo} onClick={() => pedir(a.jeito)}>{a.rotulo}</Button>)}
              <Button variant="ghost" size="sm" disabled={!!pedindo} onClick={desfazer}>Desfazer</Button>
            </>}
        </div>
      )}
      </div>
    </section>
  );
}
