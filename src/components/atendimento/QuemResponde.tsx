import { Bot, UserRound } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { useConversaDoAtendente, useEstadoDoAtendente, usePassarConversa, useTemFluxoNoInstagram } from "@/hooks/queries/useAtendente";
import { useAcao } from "@/hooks/useAcao";
import { estaComEquipe } from "@/lib/atendente";
import { identidadeCanonica, type Conversa } from "./conversas";

/** Quem está com a conversa, o atendente automático ou a equipe, e o botão que troca. Só aparece com ele ligado. */
export function QuemResponde({ conversa }: { conversa: Conversa }) {
  const { data: atendente } = useEstadoDoAtendente();
  const noInstagram = conversa.canal === "instagram";
  const { data: temFluxo } = useTemFluxoNoInstagram(noInstagram);
  const vale = noInstagram ? !!temFluxo && !!atendente : !!atendente?.ligado;
  const identidade = identidadeCanonica(conversa.canal, conversa.identidade);
  const telefone = noInstagram ? `ig:${identidade}` : identidade;
  const { data: estado, isPending } = useConversaDoAtendente(vale ? telefone : null);
  const passar = usePassarConversa();
  const agir = useAcao();
  if (!vale || !atendente || isPending) return null;

  const daEquipe = [...conversa.mensagens].reverse().find((m) => m.direction === "outbound" && !m.automatica && m.status !== "failed");
  const comEquipe = estaComEquipe({
    pausadoAte: estado?.pausado_ate ?? null, liberadoEm: estado?.liberado_em ?? null,
    ultimaDaEquipe: daEquipe?.created_at ?? null, pausaHoras: atendente.pausa_horas, agora: Date.now(),
  });
  const Icone = comEquipe ? UserRound : Bot;
  return (
    <div className="flex min-h-10 shrink-0 items-center gap-2 border-b border-border bg-surface-2 py-1 pl-4 pr-2 text-sm md:pl-5">
      <Icone aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p role="status" className="min-w-0 flex-1 truncate">{comEquipe ? "Com a equipe" : "Atendente automático respondendo"}</p>
      <Button variant="ghost" size="sm" disabled={passar.isPending}
        onClick={() => void agir(() => passar.mutateAsync({ telefone, equipe: !comEquipe }), { erro: "Não deu para trocar quem responde" })}>
        {comEquipe ? "Devolver ao automático" : "Assumir"}
      </Button>
    </div>
  );
}
