import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AlertCircle, ArrowUp, Sparkles } from "@/components/icones";
import { ErrorState } from "@/components/layout/EstadoDaLista";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { TAMANHO_DA_PERGUNTA } from "../../../supabase/functions/_shared/agente/texto";
import { sugestoes, useConversaDoAgente } from "./agente";
import { CartaoDaAcao } from "./CartaoDaAcao";
import { TextoDoAgente } from "./TextoDoAgente";
import { faltaResposta, useMensagens } from "./useConversas";
import { useFazerAcao } from "./useFazerAcao";

const ALTURA_MAXIMA = 200;

const Rosto = ({ grande = false }: { grande?: boolean }) => (
  <span aria-hidden="true" className={cn("vx-rosto-do-agente flex shrink-0 items-center justify-center rounded-full", grande ? "h-12 w-12" : "h-7 w-7")}><Sparkles filled className={grande ? "h-6 w-6" : "h-4 w-4"} /></span>
);
const DaPessoa = ({ texto }: { texto: string }) => (
  <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-primary-fill px-3.5 py-2 text-sm text-primary-foreground">{texto}</p>
);
const Pensando = ({ passo }: { passo: string | null }) => <p role="status" className="vx-pensando py-1 text-sm">{passo ?? "Pensando"}…</p>;

/** A conversa e o campo. É a mesma peça no painel e na página, e a mesma conversa. */
export function Conversa({ largo = false }: { largo?: boolean }) {
  const { id, nova, andamento, falha, perguntar, recorte, texto, escrever } = useConversaDoAgente();
  const { profile } = useAuth();
  const { pathname, search } = useLocation();
  const aqui = andamento?.conversa === id ? andamento : null;
  const { data: mensagens = [], isLoading, isError, refetch } = useMensagens(id, nova, !!aqui);
  const { fazer, cancelar } = useFazerAcao(id);
  const campo = useRef<HTMLTextAreaElement>(null);
  const rolagem = useRef<HTMLDivElement>(null);
  const [noFim, setNoFim] = useState(true);
  const toque = window.matchMedia("(pointer: coarse)").matches;
  const ultima = mensagens.at(-1);
  const vazia = !mensagens.length && !aqui && !isLoading && !isError;
  const nome = profile?.name?.trim().split(/\s+/)[0];
  const erro = falha?.conversa === id ? falha.motivo : null;

  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(ALTURA_MAXIMA, el.scrollHeight)}px`;
  }, [texto]);
  useEffect(() => { if (!toque) campo.current?.focus({ preventScroll: true }); }, [id, toque]);
  // Acompanha a resposta, a menos que a pessoa tenha subido para reler.
  useLayoutEffect(() => { const el = rolagem.current; if (el && noFim) el.scrollTop = el.scrollHeight; }, [noFim, mensagens, aqui, erro]);
  useLayoutEffect(() => setNoFim(true), [id, aqui?.pergunta]);

  const enviar = (t: string) => { if (!andamento) perguntar(t); };
  const alterar = () => { escrever("Altere: "); campo.current?.focus(); };
  const coluna = cn("mx-auto w-full", largo ? "max-w-3xl px-4 md:px-6" : "px-4");

  return (
    <>
      <div ref={rolagem} onScroll={(e) => { const el = e.currentTarget; setNoFim(el.scrollHeight - el.scrollTop - el.clientHeight < 80); }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {vazia ? (
          <div data-fiel className={cn(coluna, "flex min-h-full flex-col items-center justify-center gap-5 py-8 text-center")}>
            <Rosto grande />
            <div>
              <h2 className="vx-titulo-painel">{nome ? `Como posso ajudar, ${nome}?` : "Como posso ajudar?"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">Leio seu CRM, respondo e deixo pronto o próximo passo.</p>
            </div>
            <div className="flex w-full max-w-md flex-col gap-2">
              {sugestoes(pathname, search, recorte).map((s) => <Button key={s} variant="outline" className="h-10 justify-start font-normal max-md:h-11" disabled={!!andamento} onClick={() => enviar(s)}>{s}</Button>)}
            </div>
          </div>
        ) : (
          <div role="log" aria-label="Conversa com o agente" aria-busy={!!aqui} className={cn(coluna, "space-y-5 py-5")}>
            {isLoading && <div className="space-y-5"><Skeleton className="ml-auto h-9 w-3/5 rounded-2xl" /><Skeleton className="h-24 w-full" /></div>}
            {isError && !mensagens.length && <ErrorState titulo="Não foi possível abrir a conversa" onTentarNovamente={() => void refetch()} />}
            {mensagens.map((m) => m.quem === "pessoa" ? <DaPessoa key={m.id} texto={m.texto} /> : (
              <div key={m.id} className="flex items-start gap-3">
                <Rosto />
                <div className="min-w-0 flex-1 space-y-3 pt-0.5">
                  {m.texto && <TextoDoAgente texto={m.texto} />}
                  {m.acao && m.acao_estado && <CartaoDaAcao acao={m.acao} estado={m.acao_estado} atual={m.id === ultima?.id && !aqui} onFazer={() => fazer(m.id, m.acao!)} onCancelar={() => cancelar(m.id)} onAlterar={alterar} />}
                </div>
              </div>
            ))}
            {aqui && <DaPessoa texto={aqui.pergunta} />}
            {(aqui || faltaResposta(ultima)) && (
              <div className="flex items-start gap-3">
                <Rosto />
                <div className="min-w-0 flex-1 pt-0.5">{aqui?.texto ? <TextoDoAgente texto={aqui.texto} chegando /> : <Pensando passo={aqui?.passo ?? null} />}</div>
              </div>
            )}
          </div>
        )}
      </div>
      <form className={cn(coluna, "shrink-0 pb-4 pt-2")} onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
        {erro && <p role="alert" className="mb-3 flex items-start gap-2 text-sm text-destructive"><AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{erro}</p>}
        <div data-fiel={!texto || undefined} className="vx-ia rounded-lg" data-lendo={!!aqui || undefined}>
          <div className="vx-ia-miolo flex items-end gap-2 p-1.5 pl-3">
            <textarea ref={campo} rows={1} value={texto} maxLength={TAMANHO_DA_PERGUNTA} aria-label="Pergunte ou peça algo ao agente" placeholder="Pergunte ou peça algo"
              onChange={(e) => escrever(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !toque) { e.preventDefault(); enviar(texto); } }}
              className="min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 text-sm leading-5 outline-none placeholder:text-muted-foreground max-md:text-base" />
            <Button type="submit" size="icon" className="h-9 w-9 shrink-0" aria-label="Enviar ao agente" disabled={!texto.trim() || !!andamento}><ArrowUp aria-hidden="true" /></Button>
          </div>
        </div>
      </form>
    </>
  );
}
