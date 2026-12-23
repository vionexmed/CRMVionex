import { useState } from "react";
import { CheckCircle2, Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import type { Acao, EstadoDaAcao } from "@/lib/api/agente";
import { cn } from "@/lib/utils";

const BOTAO: Record<Acao["tipo"], string> = { tarefas: "Criar", etapas: "Mudar etapa", mensagem: "Levar para a conversa", orcamento: "Criar orçamento" };
const FEITO: Record<Acao["tipo"], string> = { tarefas: "Criado", etapas: "Etapa alterada", mensagem: "Levada para a conversa", orcamento: "Orçamento criado" };

/** O que o agente propôs. Nada acontece antes do clique, e só o último cartão da conversa tem botões. */
export function CartaoDaAcao({ acao, estado, atual, onFazer, onCancelar, onAlterar }: {
  acao: Acao; estado: EstadoDaAcao; atual: boolean; onFazer: () => Promise<unknown>; onCancelar: () => Promise<unknown>; onAlterar: () => void;
}) {
  const [ocupado, setOcupado] = useState<"fazer" | "cancelar" | null>(null);
  const ao = (qual: "fazer" | "cancelar", f: () => Promise<unknown>) => () => { setOcupado(qual); void f().finally(() => setOcupado(null)); };
  const pendente = estado === "aguardando" && atual;
  return (
    <section aria-label={acao.titulo} className={cn("rounded-lg border p-3 text-sm", pendente ? "border-primary bg-accent" : "border-border bg-card")}>
      <p className="font-semibold">{acao.titulo}</p>
      {acao.tipo === "mensagem"
        ? <p className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-card px-3 py-2">{acao.linhas[0]}</p>
        : <ul className="mt-2 divide-y divide-border rounded-md border border-border bg-card">{acao.linhas.map((l, i) => <li key={i} className="px-3 py-2">{l}</li>)}</ul>}
      {pendente ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={!!ocupado} onClick={ao("fazer", onFazer)}>{ocupado === "fazer" && <Loader2 aria-hidden="true" className="animate-spin" />}{BOTAO[acao.tipo]}</Button>
          <Button size="sm" variant="outline" disabled={!!ocupado} onClick={onAlterar}>Alterar</Button>
          <Button size="sm" variant="ghost" disabled={!!ocupado} onClick={ao("cancelar", onCancelar)}>Cancelar</Button>
        </div>
      ) : (
        <p className={cn("mt-2 flex items-center gap-1.5", estado === "feita" ? "text-success" : "text-muted-foreground")}>
          {estado === "feita" && <CheckCircle2 filled aria-hidden="true" className="h-4 w-4" />}{estado === "feita" ? FEITO[acao.tipo] : estado === "cancelada" ? "Cancelado" : "Não usado"}
        </p>
      )}
    </section>
  );
}
