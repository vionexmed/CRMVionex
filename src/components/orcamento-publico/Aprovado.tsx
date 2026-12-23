import { useMemo, useState } from "react";
import qrcode from "qrcode-generator";
import { Check, CheckCircle2, Copy, ExternalLink, Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { formatarDataHora, formatarMoeda } from "@/lib/formato";
import { AssinaturaFeita } from "./Assinatura";
import type { PagamentoDaProposta, Proposta } from "@/lib/api/orcamento-publico";

/** Logo depois de aprovar: o agradecimento, o pagamento e o comprovante. */
export function Aprovado({ proposta: p, aoAvisar, avisando }: { proposta: Proposta; aoAvisar: () => void; avisando: boolean }) {
  const c = p.comprovante;
  return (
    <>
      <section className="rounded-xl bg-card p-6 text-center shadow-card sm:p-8">
        <CheckCircle2 filled aria-hidden="true" className="mx-auto h-12 w-12 text-success" />
        <h2 className="vx-titulo-tela mt-3">Orçamento aprovado</h2>
        <p className="mt-1 text-muted-foreground">{p.responsavel ?? p.empresa ?? "A equipe"} já recebeu o aviso e vai falar com você sobre os próximos passos.</p>
      </section>
      {p.pagamento?.valor ? <Pagamento pagamento={p.pagamento} moeda={p.moeda} aoAvisar={aoAvisar} avisando={avisando} /> : null}
      <section aria-label="Comprovante" className="rounded-xl bg-card p-4 shadow-card sm:p-6">
        <h2 className="vx-titulo-secao">Comprovante</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <Dado rotulo="Aprovado por">{c?.nome ?? p.decidido_por}</Dado>
          <Dado rotulo="Quando">{formatarDataHora(p.decidido_em)}</Dado>
          <Dado rotulo="Total">{formatarMoeda(p.total, p.moeda)}</Dado>
          {c?.documento && <Dado rotulo="CPF ou CNPJ">{c.documento}</Dado>}
          {c && <Dado rotulo="Código"><span className="whitespace-nowrap font-mono text-sm tracking-tight">{c.codigo}</span></Dado>}
        </dl>
        {c?.assinatura && <AssinaturaFeita assinatura={c.assinatura} nome={c.nome} className="mt-4" />}
      </section>
    </>
  );
}

const Dado = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
  <div className="min-w-0"><dt className="text-muted-foreground">{rotulo}</dt><dd className="break-words font-medium tabular-nums">{children}</dd></div>
);

function Pagamento({ pagamento: p, moeda, aoAvisar, avisando }: { pagamento: PagamentoDaProposta; moeda: string; aoAvisar: () => void; avisando: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const qr = useMemo(() => {
    if (!p.copia_e_cola) return null;
    const q = qrcode(0, "M");
    q.addData(p.copia_e_cola); q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (q.isDark(l, c)) d += `M${c} ${l}h1v1h-1z`;
    return { n, d };
  }, [p.copia_e_cola]);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(p.copia_e_cola!); setCopiado(true); setTimeout(() => setCopiado(false), 3000); } catch { /* o código está à vista para copiar à mão */ }
  };
  return (
    <section aria-label="Pagamento" className="rounded-xl bg-card p-4 shadow-card sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="vx-titulo-secao">{p.entrada ? `Pagar a entrada de ${p.entrada}%` : "Pagar agora"}</h2>
        <p className="text-xl font-semibold tabular-nums">{formatarMoeda(p.valor ?? 0, moeda)}</p>
      </div>
      {qr && (
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <svg viewBox={`-2 -2 ${qr.n + 4} ${qr.n + 4}`} role="img" aria-label="QR code do Pix" shapeRendering="crispEdges" className="h-44 w-44 shrink-0 rounded-lg border border-border bg-white text-black"><path d={qr.d} fill="currentColor" /></svg>
          <div className="w-full min-w-0 flex-1 space-y-3">
            <p className="text-sm text-muted-foreground">Abra o app do seu banco, escolha Pix e aponte para o código. No celular, copie e cole.</p>
            {p.recebedor && <p className="text-sm">Quem recebe: <strong className="font-semibold">{p.recebedor}</strong></p>}
            <Button size="lg" className="w-full" onClick={() => void copiar()}>{copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copiado ? "Código copiado" : "Copiar código Pix"}</Button>
            <p className="rounded-md bg-surface-2 p-2"><span className="line-clamp-2 select-all break-all font-mono text-xs text-muted-foreground">{p.copia_e_cola}</span></p>
          </div>
        </div>
      )}
      {p.endereco && (
        <Button size="lg" variant={qr ? "outline" : "default"} className="mt-4 w-full" asChild>
          <a href={p.endereco} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" />{qr ? "Pagar de outra forma" : "Ir para o pagamento"}</a>
        </Button>
      )}
      <div className="mt-4 border-t border-border pt-3 text-center text-sm">
        {p.avisado
          ? <p className="flex items-center justify-center gap-2 text-muted-foreground"><Check aria-hidden="true" className="h-4 w-4 text-success" />Avisamos a equipe. Agora é só aguardar a confirmação.</p>
          : <Button variant="ghost" onClick={aoAvisar} disabled={avisando}>{avisando && <Loader2 aria-hidden="true" className="animate-spin" />}Já paguei</Button>}
      </div>
    </section>
  );
}
