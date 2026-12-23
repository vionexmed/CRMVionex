import { forwardRef, useState, type FormEvent } from "react";
import { Loader2, Send } from "@/components/icones";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatarDataHoraCurta } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { guardarNome, nomeGuardado, type Mensagem } from "@/lib/api/orcamento-publico";

/** A conversa sobre o orçamento, na própria página. O nome só é pedido na primeira vez. */
export const Duvidas = forwardRef<HTMLTextAreaElement, {
  conversa: Mensagem[]; empresa: string; soLeitura?: boolean;
  aoEnviar: (m: { nome: string; texto: string }) => Promise<string | null>;
}>(function Duvidas({ conversa, empresa, soLeitura = false, aoEnviar }, ref) {
  const [nome, setNome] = useState(nomeGuardado);
  const [pedirNome] = useState(() => !nomeGuardado());
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    if (!texto.trim() || !nome.trim()) { setErro(texto.trim() ? "Escreva seu nome." : "Escreva a sua dúvida."); return; }
    setEnviando(true); setErro(null);
    guardarNome(nome.trim());
    const falha = await aoEnviar({ nome: nome.trim(), texto: texto.trim() });
    setEnviando(false);
    if (falha) setErro(falha); else setTexto("");
  };
  return (
    <section id="duvidas" aria-label="Dúvidas" className="scroll-mt-4 rounded-xl bg-card p-4 shadow-card sm:p-6">
      <h2 className="vx-titulo-secao">Ficou com dúvida?</h2>
      {conversa.length === 0 && <p className="mt-1 text-sm text-muted-foreground">Pergunte aqui. A resposta aparece nesta página.</p>}
      {conversa.length > 0 && (
        <ol aria-live="polite" className="mt-4 space-y-3">
          {conversa.map((m) => {
            const meu = m.autor === "cliente";
            return (
              <li key={m.id} className={cn("flex flex-col", meu ? "items-end" : "items-start")}>
                <p className={cn("max-w-[85%] whitespace-pre-line break-words rounded-xl px-3 py-2 text-sm", meu ? "rounded-br-sm bg-accent" : "rounded-bl-sm bg-surface-2")}>{m.texto}</p>
                <p className="mt-1 text-xs text-muted-foreground">{meu ? m.nome : m.nome ?? empresa}, {formatarDataHoraCurta(m.em)}</p>
              </li>
            );
          })}
        </ol>
      )}
      {!soLeitura && (
        <form onSubmit={(e) => void enviar(e)} noValidate className="mt-4 space-y-3">
          {pedirNome && <Campo rotulo="Seu nome"><Input value={nome} autoComplete="name" maxLength={120} onChange={(e) => setNome(e.target.value)} /></Campo>}
          <Campo rotulo="Sua mensagem">
            {(c) => <Textarea {...c} ref={ref} value={texto} rows={2} maxLength={2000} onChange={(e) => setTexto(e.target.value)} />}
          </Campo>
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <div className="flex justify-end"><Button type="submit" variant="outline" disabled={enviando}>{enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Send aria-hidden="true" />}Enviar</Button></div>
        </form>
      )}
    </section>
  );
});
