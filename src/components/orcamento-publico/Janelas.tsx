import { useState, type FormEvent } from "react";
import { Loader2 } from "@/components/icones";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { documentoValido, formatarDocumento } from "../../../supabase/functions/_shared/orcamento/pix";
import { CampoDeAssinatura } from "./Assinatura";
import { guardarNome, nomeGuardado } from "@/lib/api/orcamento-publico";

type Envio = { enviando: boolean; erro: string | null };

/** Aprovar: o nome e, quando a empresa pede, documento e assinatura. */
export function JanelaDeAprovar({ aberta, aoFechar, total, pedirAssinatura, aoEnviar, enviando, erro }: Envio & {
  aberta: boolean; aoFechar: () => void; total: string; pedirAssinatura: boolean;
  aoEnviar: (dados: { nome: string; documento?: string; assinatura?: string }) => void;
}) {
  const [nome, setNome] = useState(nomeGuardado);
  const [documento, setDocumento] = useState("");
  const [assinatura, setAssinatura] = useState("");
  const [tentou, setTentou] = useState(false);
  const problemas = {
    nome: nome.trim() ? null : "Escreva seu nome.",
    documento: !pedirAssinatura || documentoValido(documento) ? null : "Confira o CPF ou CNPJ.",
    assinatura: !pedirAssinatura || assinatura ? null : "Falta assinar.",
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (Object.values(problemas).some(Boolean)) { setTentou(true); return; }
    guardarNome(nome.trim());
    aoEnviar({ nome: nome.trim(), ...(pedirAssinatura ? { documento, assinatura } : {}) });
  };
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && !enviando && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={enviar} noValidate className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Aprovar orçamento</DialogTitle>
            <DialogDescription>Total de <strong className="font-semibold text-foreground">{total}</strong></DialogDescription>
          </DialogHeader>
          <Campo rotulo="Seu nome" erro={tentou ? problemas.nome : null}><Input value={nome} autoComplete="name" maxLength={120} onChange={(e) => setNome(e.target.value)} /></Campo>
          {pedirAssinatura && (
            <>
              <Campo rotulo="CPF ou CNPJ" erro={tentou ? problemas.documento : null}><Input value={documento} inputMode="numeric" autoComplete="off" onChange={(e) => setDocumento(formatarDocumento(e.target.value))} /></Campo>
              <CampoDeAssinatura valor={assinatura} onChange={setAssinatura} nome={nome} erro={tentou ? problemas.assinatura : null} />
            </>
          )}
          <p className="text-xs text-muted-foreground">Seu nome, a data e o que foi escolhido ficam no comprovante.</p>
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <DialogFooter>
            <Button type="submit" size="lg" className="w-full" disabled={enviando}>{enviando && <Loader2 aria-hidden="true" className="animate-spin" />}Aprovar {total}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const MOTIVOS = ["O preço", "O prazo", "Escolhi outra empresa", "Não preciso mais"];

/** Recusar, com uma saída antes: pedir para mudar alguma coisa. */
export function JanelaDeRecusar({ aberta, aoFechar, aoEnviar, aoPedirAjuste, enviando, erro }: Envio & {
  aberta: boolean; aoFechar: () => void; aoPedirAjuste: () => void; aoEnviar: (dados: { nome: string; motivo: string }) => void;
}) {
  const [nome, setNome] = useState(nomeGuardado);
  const [motivo, setMotivo] = useState("");
  const [detalhe, setDetalhe] = useState("");
  const [tentou, setTentou] = useState(false);
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) { setTentou(true); return; }
    guardarNome(nome.trim());
    aoEnviar({ nome: nome.trim(), motivo: [motivo, detalhe.trim()].filter(Boolean).join(". ") });
  };
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && !enviando && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={enviar} noValidate className="flex min-w-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Recusar orçamento</DialogTitle>
            <DialogDescription>Se for só um detalhe, <button type="button" onClick={aoPedirAjuste} className="rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">peça uma mudança</button>.</DialogDescription>
          </DialogHeader>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">O que pesou?</legend>
            <div className="flex flex-wrap gap-2">
              {MOTIVOS.map((m) => (
                <button key={m} type="button" aria-pressed={motivo === m} onClick={() => setMotivo(motivo === m ? "" : m)}
                  className={cn("min-h-control rounded-full border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", motivo === m ? "border-primary bg-accent font-semibold" : "border-input hover:bg-surface-2")}>{m}</button>
              ))}
            </div>
          </fieldset>
          <Campo rotulo="Quer explicar? (opcional)"><Textarea value={detalhe} maxLength={450} rows={2} onChange={(e) => setDetalhe(e.target.value)} /></Campo>
          <Campo rotulo="Seu nome" erro={tentou && !nome.trim() ? "Escreva seu nome." : null}><Input value={nome} autoComplete="name" maxLength={120} onChange={(e) => setNome(e.target.value)} /></Campo>
          {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar} disabled={enviando}>Voltar</Button>
            <Button type="submit" variant="destructive" disabled={enviando}>{enviando && <Loader2 aria-hidden="true" className="animate-spin" />}Recusar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
