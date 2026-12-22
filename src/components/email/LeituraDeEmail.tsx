import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Clock, Forward, Importante, Loader2, Maximize2, Minimize2, MoreHorizontal, Printer, Reply, ReplyAll, Send, Star, Trash2, X } from "@/components/icones";
import { emailLimpo } from "@/components/atendimento/documento-do-email";
import { EmailFormatado } from "@/components/atendimento/EmailFormatado";
import { assuntoDaResposta } from "@/components/atendimento/conversas";
import { Iniciais } from "@/components/layout/ListaV1";
import { BarraDeMensagem, BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useCorposDeEmail } from "@/hooks/queries/useAtendimento";
import { supabase } from "@/integrations/supabase/client";
import type { Email } from "@/lib/api/emails";
import { enderecoValido, separarEnderecos, textoParaHtml } from "@/lib/email-composto";
import { erroDaFuncao, mensagemErro } from "@/lib/erro-supabase";
import { formatarDataHora, formatarDataHoraCurta, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { Anexos } from "./Anexos";
import { BotaoComDica, BotoesDeAcao } from "./BotoesDeAcao";
import {
  adiado, assuntoDoEncaminhado, corpoDoEncaminhado, destinatariosDaResposta, opcoesDeAdiamento, quandoFoi, temMaisGente,
  type AcaoDoGmail, type ModoDeResposta,
} from "./caixa";
import { imprimirEmail } from "./imprimir";

/** O que se está escrevendo sobre UM e-mail. Fica com ele ao trocar de mensagem. */
export type RascunhoDeResposta = { modo: ModoDeResposta; texto: string; para: string };

const TITULO: Record<ModoDeResposta, string> = { responder: "Responder", todos: "Responder a todos", encaminhar: "Encaminhar" };

function Escrever({ email, html, minhaConta, rascunho, onRascunho, onEnviado }: {
  email: Email; html: string; minhaConta: string;
  rascunho: RascunhoDeResposta; onRascunho: (r: RascunhoDeResposta | null) => void; onEnviado: () => void;
}) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const caixa = useRef<HTMLFormElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const encaminhando = rascunho.modo === "encaminhar";
  const { para, cc } = encaminhando
    ? { para: separarEnderecos(rascunho.para), cc: [] }
    : destinatariosDaResposta(email, rascunho.modo as "responder" | "todos", minhaConta);

  useEffect(() => {
    caixa.current?.scrollIntoView({ block: "end" });
    if (!encaminhando) campo.current?.focus({ preventScroll: true });
  }, [encaminhando]);

  const pronto = para.length > 0 && (encaminhando || rascunho.texto.trim() !== "");
  const enviar = async () => {
    if (!pronto || enviando) return;
    const invalido = para.find((e) => !enderecoValido(e));
    if (invalido) { setErro(`“${invalido}” não é um endereço de e-mail.`); return; }
    setErro(null);
    setEnviando(true);
    try {
      const motivo = await erroDaFuncao(await supabase.functions.invoke("gmail-send", {
        body: {
          contact_id: encaminhando ? null : email.contact_id, deal_id: encaminhando ? null : email.deal_id,
          to: para, cc,
          subject: encaminhando ? assuntoDoEncaminhado(email.subject) : assuntoDaResposta(email.subject),
          html: encaminhando ? corpoDoEncaminhado(rascunho.texto, email, emailLimpo(html)) : textoParaHtml(rascunho.texto),
          // Mantém a resposta na mesma conversa, no Gmail de quem envia e no de quem recebe.
          reply_to_message_id: encaminhando ? null : email.message_id,
        },
      }));
      if (motivo) throw new Error(motivo);
      onEnviado();
    } catch (e) {
      setErro(mensagemErro(e));
      setEnviando(false);
    }
  };

  return (
    <form ref={caixa} aria-label={TITULO[rascunho.modo]} onSubmit={(e) => { e.preventDefault(); void enviar(); }} className="vx-caixa-de-resposta rounded-lg bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border py-1 pl-3.5 pr-1">
        <p className="min-w-0 truncate text-xs text-muted-foreground">
          {encaminhando ? "Encaminhar" : <>Para <span className="text-foreground">{para.join(", ")}</span>{cc.length > 0 && <>, cópia para <span className="text-foreground">{cc.join(", ")}</span></>}</>}
        </p>
        <BotaoDeIcone aria-label="Descartar" title="Descartar" icone={<X aria-hidden="true" />} onClick={() => onRascunho(null)} />
      </div>
      {encaminhando && (
        <div className="px-3.5 pt-3">
          <Campo rotulo="Para"><Input autoFocus value={rascunho.para} onChange={(e) => onRascunho({ ...rascunho, para: e.target.value })} placeholder="nome@empresa.com.br" /></Campo>
        </div>
      )}
      <textarea
        ref={campo} value={rascunho.texto} rows={6} onChange={(e) => onRascunho({ ...rascunho, texto: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(); } }}
        placeholder={encaminhando ? "Mensagem (opcional)" : "Escreva sua resposta"} aria-label={encaminhando ? "Mensagem" : "Resposta"}
        className="block w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-sm outline-none placeholder:text-muted-foreground max-md:text-base"
      />
      {encaminhando && !!email.attachments?.length && <p className="px-3.5 text-xs text-muted-foreground">O texto original vai junto. Os anexos não: baixe-os aqui e envie pelo Gmail se precisar deles.</p>}
      {erro && <p role="alert" className="px-3.5 pt-2 text-xs text-destructive">E-mail não enviado. {erro}</p>}
      <div className="flex items-center justify-between gap-3 px-2 pb-2 pl-3.5 pt-1">
        <span className="text-xs text-muted-foreground max-md:invisible">Ctrl + Enter envia</span>
        <Button type="submit" disabled={!pronto || enviando}>{enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}Enviar</Button>
      </div>
    </form>
  );
}

export function LeituraDeEmail({ email, nome, minhaConta, ampla, onAmpla, rascunho, onRascunho, onFechar, onAgir, onMover, onEstrela, onImportante, onAdiar, onRemover, onEnviado }: {
  email: Email; nome: string; minhaConta: string;
  /** Sem a lista ao lado, para ler com a largura toda. */
  ampla: boolean; onAmpla: () => void;
  rascunho: RascunhoDeResposta | null; onRascunho: (r: RascunhoDeResposta | null) => void;
  onFechar: () => void;
  onAgir: (acao: AcaoDoGmail) => void;
  onMover: (pasta: { id: string; nome: string }) => Promise<boolean>;
  onEstrela: () => void; onImportante: () => void; onAdiar: (ate: Date | null) => void; onRemover: () => void; onEnviado: () => void;
}) {
  const { profile } = useAuth();
  const corpos = useCorposDeEmail([email.id]);
  const html = corpos.data?.[email.id];
  const enviado = email.direction === "outbound";
  const guardado = email.is_trashed || email.is_spam;
  const escrever = (modo: ModoDeResposta) => onRascunho({ modo, texto: rascunho?.texto ?? "", para: "" });

  return (
    <>
      <header className="flex h-12 shrink-0 items-center gap-0.5 border-b border-border bg-card px-2 max-md:h-14">
        <span className="md:hidden"><BotaoDeIcone aria-label="Voltar para a lista" icone={<ArrowLeft aria-hidden="true" />} onClick={onFechar} /></span>
        <BotoesDeAcao emails={[email]} onAgir={onAgir} onMover={onMover} />
        <span className="flex-1" />
        <span className="hidden md:block"><BotaoComDica aria-label={ampla ? "Mostrar a lista" : "Ampliar a leitura"} icone={ampla ? Minimize2 : Maximize2} onClick={onAmpla} /></span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><BotaoDeIcone aria-label="Mais ações" icone={<MoreHorizontal aria-hidden="true" />} /></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56">
            <DropdownMenuItem onSelect={onImportante}><Importante aria-hidden="true" />{email.importance === "high" ? "Tirar de importantes" : "Marcar como importante"}</DropdownMenuItem>
            {!guardado && !enviado && (adiado(email)
              ? <DropdownMenuItem onSelect={() => onAdiar(null)}><Clock aria-hidden="true" />Trazer de volta agora</DropdownMenuItem>
              : opcoesDeAdiamento().map((o, i) => <DropdownMenuItem key={o.rotulo} onSelect={() => onAdiar(o.ate)}>{i === 0 ? <Clock aria-hidden="true" /> : <span className="w-5" />}Adiar: {o.rotulo.toLowerCase()}</DropdownMenuItem>))}
            <DropdownMenuItem disabled={html === undefined} onSelect={() => imprimirEmail(email, html ?? "")}><Printer aria-hidden="true" />Imprimir</DropdownMenuItem>
            {email.is_trashed && <>
              <DropdownMenuSeparator />
              {/* Apagar no Gmail exige acesso TOTAL à caixa; o que temos só leva à lixeira. O rótulo diz a verdade. */}
              <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={onRemover}><Trash2 aria-hidden="true" />Remover do CRM</DropdownMenuItem>
            </>}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto max-w-4xl space-y-5 px-4 py-5 md:px-8 md:py-6">
          <div className="flex items-start justify-between gap-4">
            <h2 className="vx-titulo-painel min-w-0 break-words">{email.subject || "(sem assunto)"}</h2>
            <BotaoDeIcone aria-label={email.is_starred ? "Tirar estrela" : "Marcar com estrela"} aria-pressed={!!email.is_starred} onClick={onEstrela}
              icone={<Star aria-hidden="true" filled={email.is_starred} className={cn("!h-5 !w-5", email.is_starred && "text-warning")} />} />
          </div>

          <div className="flex items-start gap-3">
            <Iniciais nome={enviado ? profile?.name || minhaConta : nome} destaque={enviado} tamanho="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="min-w-0 truncate text-sm font-semibold">{enviado ? "Você" : nome}</p>
                <time dateTime={quandoFoi(email)} className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatarDataHora(quandoFoi(email))}</time>
              </div>
              <p className="break-words text-xs text-muted-foreground">
                {!enviado && nome !== email.from_email && <>{email.from_email}<br /></>}
                Para {(email.to_emails ?? []).join(", ")}{!!email.cc_emails?.length && <>, cópia para {email.cc_emails.join(", ")}</>}
              </p>
              {email.contact_id && (
                <p className="mt-1.5 flex gap-4 text-xs">
                  <Link to={`/contacts?id=${email.contact_id}`} className="text-primary hover:underline">Ver contato</Link>
                  <Link to={`/atendimento?thread=email:${email.contact_id}`} className="text-primary hover:underline">Ver conversa</Link>
                </p>
              )}
              {enviado && email.open_count > 0 && <p className="mt-1.5 text-xs text-muted-foreground">Aberto {email.open_count} {pluralizar(email.open_count, "vez", "vezes")}{email.click_count > 0 && `, ${email.click_count} ${pluralizar(email.click_count, "clique")} em links`}</p>}
            </div>
          </div>

          {email.is_spam && <BarraDeMensagem tom="atencao">Este e-mail está no spam. Desconfie de links e pedidos de dados.</BarraDeMensagem>}
          {adiado(email) && <BarraDeMensagem tom="info">Volta para a caixa de entrada em {formatarDataHoraCurta(email.snoozed_until)}.</BarraDeMensagem>}

          {corpos.isError ? (
            <BarraDeMensagem tom="perigo" acao={<Button variant="outline" size="sm" onClick={() => void corpos.refetch()}>Tentar novamente</Button>}>O texto do e-mail não carregou.</BarraDeMensagem>
          ) : html === undefined ? (
            <div role="status" aria-label="Carregando o e-mail" className="space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /></div>
          ) : html ? (
            <EmailFormatado html={html} titulo={email.subject || "E-mail"} />
          ) : <p className="text-sm text-muted-foreground">Este e-mail não tem texto.</p>}

          {!!email.attachments?.length && email.message_id && <Anexos messageId={email.message_id} anexos={email.attachments} />}

          {rascunho ? (
            <Escrever key={`${email.id}-${rascunho.modo}`} email={email} html={html ?? ""} minhaConta={minhaConta} rascunho={rascunho} onRascunho={onRascunho} onEnviado={onEnviado} />
          ) : !guardado && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => escrever("responder")}><Reply aria-hidden="true" />Responder</Button>
              {temMaisGente(email, minhaConta) && <Button variant="outline" onClick={() => escrever("todos")}><ReplyAll aria-hidden="true" />Responder a todos</Button>}
              <Button variant="outline" disabled={html === undefined} onClick={() => escrever("encaminhar")}><Forward aria-hidden="true" />Encaminhar</Button>
            </div>
          )}
        </article>
      </div>
    </>
  );
}
