import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDown, Check, CheckCheck } from "@/components/icones";
import { Button } from "@/components/ui/button";
import type { MensagemUnificada } from "@/lib/api/atendimento";
import { chaveDoDia, formatarHora } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { autorDaMensagem, ondeAconteceu, textoDaMensagem, tituloDoDia, type Conversa } from "./conversas";

/** Envio que ainda não voltou do banco. */
export type EnvioPendente = { id: string; texto: string; created_at: string };

function Situacao({ m }: { m: MensagemUnificada }) {
  if (m.direction !== "outbound") return null;
  if (m.status === "failed" || m.status === "bounced") {
    return <span className="flex items-center gap-1 font-semibold text-destructive"><AlertCircle aria-hidden="true" className="h-3.5 w-3.5" />Não enviada</span>;
  }
  if (m.status === "read") return <span className="flex items-center gap-1"><CheckCheck aria-hidden="true" className="h-3.5 w-3.5 text-primary" />Lida</span>;
  if (m.status === "delivered") return <span className="flex items-center gap-1"><CheckCheck aria-hidden="true" className="h-3.5 w-3.5" />Entregue</span>;
  if (m.status === "sent") return <span className="flex items-center gap-1"><Check aria-hidden="true" className="h-3.5 w-3.5" />Enviada</span>;
  return null;
}

function Bolha({ m, autor, grudada, fecha }: { m: MensagemUnificada; autor: string | null; grudada: boolean; fecha: boolean }) {
  const saiu = m.direction === "outbound";
  const { texto, apagado } = textoDaMensagem(m), onde = ondeAconteceu(m);
  return (
    <li className={cn("flex flex-col", saiu ? "items-end" : "items-start", grudada && !onde ? "mt-0.5" : "mt-3")}>
      {onde && <span className="mb-1 px-1 text-xs text-muted-foreground">{onde}</span>}
      <div className={cn(
        "max-w-[min(34rem,82%)] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm",
        saiu ? "bg-primary-fill text-primary-foreground" : "border border-border bg-card text-foreground",
        apagado && "italic",
      )}>
        {texto}
      </div>
      {(fecha || m.status === "failed") && (
        <div className="mt-1 flex items-center gap-2 px-1 text-xs tabular-nums text-muted-foreground">
          {/* O número é um só para a equipe: o nome diz qual colega respondeu. */}
          {autor && <span className="font-semibold text-foreground">{autor}</span>}
          {formatarHora(m.created_at)}<Situacao m={m} />
        </div>
      )}
    </li>
  );
}

/**
 * A conversa aberta.
 *
 * Abre já no fim, sem deslizar; mensagem nova acompanha só quem está no fim. Quem
 * subiu para reler o histórico não é puxado de volta: ganha o botão de descer.
 */
export function Mensagens({ conversa, nome, eu, nomes, pendentes }: {
  conversa: Conversa;
  nome: string;
  /** Quem está olhando, e o nome de cada pessoa da equipe. */
  eu: string | null;
  nomes: Record<string, string>;
  pendentes: EnvioPendente[];
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const noFim = useRef(true);
  const [novas, setNovas] = useState(false);
  const total = conversa.mensagens.length + pendentes.length;

  const descer = () => {
    const el = caixa.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    noFim.current = true;
    setNovas(false);
  };

  useLayoutEffect(() => { noFim.current = true; descer(); }, [conversa.key]);
  // Ao enviar, desce sempre: a pessoa acabou de escrever e quer ver sair.
  useLayoutEffect(() => { if (pendentes.length) descer(); }, [pendentes.length]);
  useLayoutEffect(() => { if (noFim.current) descer(); else setNovas(true); }, [total]);
  // A fonte e a largura da janela mudam a altura depois.
  useEffect(() => {
    if (!lista.current) return;
    const ro = new ResizeObserver(() => { if (noFim.current) descer(); });
    ro.observe(lista.current);
    // E o campo de resposta, que cresce com o texto e com a ajuda da IA, encolhe a caixa.
    if (caixa.current) ro.observe(caixa.current);
    return () => ro.disconnect();
  }, [conversa.key]);

  let diaAnterior = "";
  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={caixa} tabIndex={0} role="log" aria-label={`Mensagens com ${nome}`}
        onScroll={(e) => {
          const el = e.currentTarget;
          noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (noFim.current) setNovas(false);
        }}
        className="relative h-full overflow-y-auto px-4 pb-4 pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:px-6"
      >
        <ul ref={lista} className="mx-auto w-full max-w-3xl">
          {conversa.mensagens.flatMap((m, i) => {
            const anterior = conversa.mensagens[i - 1];
            const proxima = conversa.mensagens[i + 1];
            const dia = chaveDoDia(m.created_at);
            const virou = dia !== diaAnterior;
            diaAnterior = dia;
            const perto = (a: MensagemUnificada | undefined, b: MensagemUnificada | undefined) => !!a && !!b && a.direction === b.direction && (a.direction === "inbound" || (a.user_id === b.user_id && a.automatica === b.automatica))
              && chaveDoDia(a.created_at) === chaveDoDia(b.created_at) && Math.abs(Date.parse(b.created_at) - Date.parse(a.created_at)) < 5 * 60_000;
            return [
              virou && <li key={`dia-${dia}`} className="mb-1 mt-5 text-center text-xs text-muted-foreground first-letter:uppercase">{tituloDoDia(m.created_at)}</li>,
              <Bolha key={m.id} m={m} autor={autorDaMensagem(m, eu, nomes)} grudada={!virou && perto(anterior, m)} fecha={!perto(m, proxima)} />,
            ];
          })}
          {pendentes.map((p) => (
            <li key={p.id} className="mt-3 flex flex-col items-end">
              <div className="max-w-[min(34rem,82%)] whitespace-pre-wrap break-words rounded-2xl bg-primary-fill px-3.5 py-2 text-sm text-primary-foreground">{p.texto}</div>
              <div className="mt-1 px-1 text-xs text-muted-foreground">Enviando…</div>
            </li>
          ))}
        </ul>
      </div>
      {novas && (
        <Button variant="outline" size="sm" onClick={descer} className="absolute bottom-3 left-1/2 -ml-16 w-32 rounded-full shadow-pop">
          <ArrowDown aria-hidden="true" />Mais recentes
        </Button>
      )}
    </div>
  );
}
