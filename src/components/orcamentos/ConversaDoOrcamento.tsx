import { useState, type FormEvent } from "react";
import { Loader2, Send } from "@/components/icones";
import { BotaoDeWhatsApp } from "@/components/orcamentos/BotaoDeWhatsApp";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/hooks/queries/useMembers";
import { useResponderDuvida } from "@/hooks/queries/useOrcamentos";
import { useAcao } from "@/hooks/useAcao";
import type { EventoDoOrcamento, OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { formatarDataHoraCurta } from "@/lib/formato";
import { cn } from "@/lib/utils";

/** As dúvidas que o cliente mandou pela página do orçamento, e a resposta, que aparece lá. */
export function ConversaDoOrcamento({ orcamento: o, eventos }: { orcamento: OrcamentoComRelacoes; eventos: EventoDoOrcamento[] }) {
  const agir = useAcao();
  const { data: membros = [] } = useMembers();
  const { mutateAsync: responder, isPending } = useResponderDuvida();
  const [texto, setTexto] = useState("");
  const conversa = eventos.filter((e) => e.tipo === "mensagem" || e.tipo === "renovar");
  if (conversa.length === 0) return null;
  const respondida = conversa.at(-1)?.autor === "equipe";

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!texto.trim() || isPending) return;
    if (await agir(() => responder({ orcamento: o, texto: texto.trim() }), { erro: "Não foi possível responder" })) setTexto("");
  };

  return (
    <section aria-label="Dúvidas do cliente">
      <h3 className="vx-titulo-secao">Dúvidas do cliente</h3>
      <ol className="mt-3 space-y-3">
        {conversa.map((m) => {
          const nosso = m.autor === "equipe";
          const quem = nosso ? membros.find((x) => x.id === m.user_id)?.name ?? "Equipe" : m.nome ?? "Cliente";
          return (
            <li key={m.id} className={cn("flex flex-col", nosso ? "items-end" : "items-start")}>
              <p className={cn("max-w-[85%] whitespace-pre-line break-words rounded-xl px-3 py-2 text-sm", nosso ? "rounded-br-sm bg-accent" : "rounded-bl-sm bg-surface-2")}>
                {m.texto || "Pediu um orçamento atualizado."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{quem}, {formatarDataHoraCurta(m.created_at)}</p>
            </li>
          );
        })}
      </ol>
      <form onSubmit={(e) => void enviar(e)} className="mt-3 space-y-2">
        <Textarea aria-label="Resposta ao cliente" value={texto} rows={2} maxLength={2000} placeholder="Escreva a resposta" onChange={(e) => setTexto(e.target.value)} />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {respondida && !texto && <BotaoDeWhatsApp orcamento={o} variant="ghost" texto={(nome, link) => `Oi${nome}! Respondi a sua dúvida no orçamento:\n${link}`}>Avisar no WhatsApp</BotaoDeWhatsApp>}
          <Button type="submit" variant="outline" disabled={!texto.trim() || isPending}>{isPending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}Responder</Button>
        </div>
      </form>
    </section>
  );
}
