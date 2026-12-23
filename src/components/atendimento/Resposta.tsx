import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Info, Loader2, Send, Sparkles } from "@/components/icones";
import { AvisoDeDesligado } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { useModelosDoWhatsApp } from "@/hooks/queries/useAtendimento";
import { ROTULO_CANAL } from "@/lib/api/atendimento";
import { mensagemErro } from "@/lib/erro-supabase";
import { AjudaDaIa } from "./AjudaDaIa";
import type { AjudaDaConversa } from "./useAjudaDaIa";
import { janelaDaConversa, modelosUtilizaveis, nomeDoModelo, preencherModelo, type Conversa } from "./conversas";

const ALTURA_MAXIMA = 200;

export type EnvioDeModelo = { nome: string; idioma: string; valores: string[] };

/** Campo de resposta: cresce com o texto e guarda um rascunho por conversa. */
export function Resposta({ conversa, whatsappLivre, rascunho, onRascunho, enviando, erro, onEnviar, onEnviarModelo, ajuda }: {
  conversa: Conversa;
  /** Número conectado por QR code: responde a qualquer hora. */
  whatsappLivre: boolean;
  rascunho: string;
  onRascunho: (v: string) => void;
  enviando: boolean;
  /** Por que o último envio falhou. Fica junto do texto: a caixa de aviso cobria o botão. */
  erro: string | null;
  onEnviar: () => void;
  onEnviarModelo: (m: EnvioDeModelo) => Promise<void>;
  /** Nula quando a empresa não tem a IA no plano. */
  ajuda: AjudaDaConversa | null;
}) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const janela = janelaDaConversa(conversa, Date.now(), whatsappLivre);
  const desligado = useRecursoDesligado(conversa.canal);
  const canal = ROTULO_CANAL[conversa.canal];
  const toque = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;

  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(ALTURA_MAXIMA, el.scrollHeight)}px`;
  }, [rascunho, conversa.key, janela.podeEnviar]);
  // No computador, abrir a conversa já deixa pronto para escrever. No toque, não:
  // o teclado cobriria a mensagem que a pessoa abriu para ler.
  useEffect(() => { if (!toque) campo.current?.focus({ preventScroll: true }); }, [conversa.key, toque]);

  // A resposta da IA chegou ao campo: o cursor vai para o fim dela, pronto para ajustar ou enviar.
  useEffect(() => {
    const el = campo.current;
    if (!ajuda?.colocada || !el || toque) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [ajuda?.colocada, toque]);

  if (desligado) {
    return (
      <footer className="shrink-0 border-t border-border bg-card px-4 py-3 md:px-6">
        <AvisoDeDesligado recurso={conversa.canal} className="mx-auto max-w-3xl" />
      </footer>
    );
  }

  if (!janela.podeEnviar) {
    return (
      <footer className="shrink-0 border-t border-border bg-card px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-3">
          <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-warning" />
          <p className="min-w-0 flex-1 basis-60 text-sm text-foreground">{janela.aviso}</p>
          {janela.precisaDeModelo && <Button onClick={() => setEscolhendoModelo(true)}>Enviar modelo</Button>}
        </div>
        {escolhendoModelo && <EscolherModelo onFechar={() => setEscolhendoModelo(false)} onEnviar={onEnviarModelo} />}
      </footer>
    );
  }

  return (
    <footer className="shrink-0 px-4 pb-4 pt-2 md:px-6">
      <div className="mx-auto max-w-3xl">
        {janela.aviso && (
          <p className="mb-2 flex items-start gap-1.5 text-xs text-muted-foreground"><Info aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />{janela.aviso}</p>
        )}
        {erro && (
          <p role="alert" className="mb-2 flex items-start gap-1.5 text-xs text-destructive"><AlertCircle aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />Mensagem não enviada. {erro}</p>
        )}
        {ajuda && <AjudaDaIa conversa={conversa} ajuda={ajuda} />}
        <div className="vx-caixa-de-resposta rounded-lg bg-card">
          <textarea
            ref={campo} value={rascunho} rows={1}
            onChange={(e) => onRascunho(e.target.value)}
            onKeyDown={(e) => {
              // No toque o Enter sempre quebra a linha, e o envio é pelo botão.
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              if (e.ctrlKey || e.metaKey || (!toque && !e.shiftKey)) { e.preventDefault(); onEnviar(); }
            }}
            placeholder={`Responder por ${canal}`} aria-label={`Responder por ${canal}`}
            maxLength={conversa.canal === "instagram" ? 1000 : 4000}
            className="block w-full resize-none bg-transparent px-3.5 pb-1 pt-3 text-sm text-foreground outline-none placeholder:text-muted-foreground max-md:text-base"
          />
          <div className="flex items-center gap-3 p-2 pt-1">
            {ajuda && (ajuda.colocada !== rascunho || !rascunho) && (
              <Button variant="ghost" size="sm" className="shrink-0 text-primary max-md:h-10" disabled={!!ajuda.pedindo || enviando}
                onClick={() => ajuda.pedir(rascunho.trim() ? "melhorar" : "sugerir")}>
                <Sparkles aria-hidden="true" />{rascunho.trim() ? "Melhorar texto" : "Sugerir resposta"}
              </Button>
            )}
            <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
              {toque ? "" : "Enter envia, Shift + Enter quebra a linha"}
            </span>
            <Button onClick={onEnviar} disabled={!rascunho.trim() || enviando} aria-label={`Enviar por ${canal}`} className="min-w-0 max-md:h-10">
              {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}Enviar
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}

/** Retomar uma conversa de WhatsApp fora das 24h, com um modelo já aprovado. */
function EscolherModelo({ onFechar, onEnviar }: { onFechar: () => void; onEnviar: (m: EnvioDeModelo) => Promise<void> }) {
  const { data, isLoading, error } = useModelosDoWhatsApp(true);
  const modelos = modelosUtilizaveis(data ?? []);
  const [escolhido, setEscolhido] = useState("");
  const [valores, setValores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const chave = (m: { nome: string; idioma: string }) => `${m.nome}|${m.idioma}`;
  const modelo = modelos.find((m) => chave(m) === escolhido) ?? null;
  const completo = !!modelo && Array.from({ length: modelo.variaveis }, (_, i) => valores[i]?.trim()).every(Boolean);

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !enviando) onFechar(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Enviar modelo</DialogTitle>
          <DialogDescription>Modelos aprovados do seu WhatsApp. Quando a pessoa responder, a conversa volta a ficar livre por 24 horas.</DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <p role="status" className="py-4 text-sm text-muted-foreground">Carregando modelos…</p>
        ) : error ? (
          <p role="alert" className="py-4 text-sm text-destructive">{mensagemErro(error)}</p>
        ) : modelos.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Nenhum modelo aprovado disponível. Sincronize os modelos em Configurações › Integrações.</p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="modelo">Modelo</Label>
              <Select value={escolhido} onValueChange={(v) => { setEscolhido(v); setValores([]); }}>
                <SelectTrigger id="modelo"><SelectValue placeholder="Escolha um modelo" /></SelectTrigger>
                <SelectContent>{modelos.map((m) => <SelectItem key={chave(m)} value={chave(m)}>{nomeDoModelo(m.nome)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {modelo && Array.from({ length: modelo.variaveis }, (_, i) => (
              <div key={i} className="space-y-1.5">
                <Label htmlFor={`variavel-${i}`}>Campo {i + 1}</Label>
                <Input id={`variavel-${i}`} value={valores[i] ?? ""} onChange={(e) => setValores((v) => { const n = [...v]; n[i] = e.target.value; return n; })} />
              </div>
            ))}
            {modelo && <p className="whitespace-pre-wrap rounded-md bg-secondary px-3.5 py-2.5 text-sm">{preencherModelo(modelo.corpo, valores)}</p>}
            {falha && <p role="alert" className="text-xs text-destructive">Modelo não enviado. {falha}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={enviando}>Cancelar</Button>
          <Button
            disabled={!completo || enviando}
            onClick={async () => {
              if (!modelo) return;
              setEnviando(true);
              setFalha(null);
              try {
                await onEnviar({ nome: modelo.nome, idioma: modelo.idioma, valores: valores.slice(0, modelo.variaveis).map((v) => v.trim()) });
                onFechar();
              } catch (e) { setFalha(mensagemErro(e)); } finally { setEnviando(false); }
            }}
          >
            {enviando && <Loader2 aria-hidden="true" className="animate-spin" />}Enviar modelo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
