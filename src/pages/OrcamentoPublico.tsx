import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { Clock, FileText, MessageCircle } from "@/components/icones";
import { LogoDaEmpresa } from "@/components/layout/Marca";
import { DocumentoDeOrcamento } from "@/components/orcamentos/DocumentoDeOrcamento";
import { Aprovado } from "@/components/orcamento-publico/Aprovado";
import { AssinaturaFeita } from "@/components/orcamento-publico/Assinatura";
import { Duvidas } from "@/components/orcamento-publico/Duvidas";
import { Itens } from "@/components/orcamento-publico/Itens";
import { JanelaDeAprovar, JanelaDeRecusar } from "@/components/orcamento-publico/Janelas";
import {
  avisarQuePagou, comEscolha, ErroDaProposta, lerConversa, lerProposta, nomeGuardado, perguntar, responder, type Proposta,
} from "@/lib/api/orcamento-publico";
import { usePaginaClara } from "@/components/orcamento-publico/usePaginaClara";
import { BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarCnpj } from "@/lib/cnpj";
import { formatarData, formatarDataHora, formatarDataPorExtenso, formatarMoeda, pluralizar } from "@/lib/formato";
import { marcaDeSettings, type Marca } from "@/lib/marca-da-empresa";
import { diasParaVencer } from "@/lib/orcamento-resumo";
import { useTituloDaAba } from "@/lib/titulo-da-aba";

/** Com que frequência a página procura resposta nova enquanto está à vista. */
const RELER_CONVERSA_MS = 20_000;

/**
 * O orçamento como o CLIENTE vê: sem login, sem CRM em volta, feito para o celular. A folha A4
 * continua existindo para imprimir e guardar, atrás de "Baixar PDF".
 */
export default function OrcamentoPublico() {
  const { token = "" } = useParams<{ token: string }>();
  const cache = useQueryClient();
  const chave = ["orcamento-publico", token];
  // Cada leitura conta como visita: nada de reler ao voltar para a aba.
  const { data: p, error, isPending, refetch } = useQuery<Proposta>({
    queryKey: chave, queryFn: () => lerProposta(token), staleTime: Infinity, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const marca = p ? marcaDeSettings(p) : undefined;
  usePaginaClara(marca?.cor);
  // Na aba vai o nome de quem mandou, e não o do CRM.
  useTituloDaAba(p && [`Orçamento ${p.numero}`, p.empresa].filter(Boolean).join(", "));

  if (isPending) return <Carregando />;
  if (!p || !marca) {
    const semLink = error?.message === "Link inválido.";
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="max-w-sm text-center">
          <FileText aria-hidden="true" className="mx-auto h-10 w-10 text-muted-foreground" />
          <h1 className="vx-titulo-painel mt-4">{semLink ? "Este link não funciona mais" : "Não deu para abrir o orçamento"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{semLink ? "Confira o endereço ou peça um link novo a quem enviou." : error?.message}</p>
          {!semLink && <Button className="mt-4" onClick={() => void refetch()}>Tentar de novo</Button>}
        </div>
      </main>
    );
  }
  return <Pagina p={p} marca={marca} token={token} trocar={(nova) => cache.setQueryData(chave, (antes?: Proposta) => ({ ...antes, ...nova }))} />;
}

type Janela = "aprovar" | "recusar" | "documento" | null;

function Pagina({ p, marca, token, trocar }: { p: Proposta; marca: Marca; token: string; trocar: (nova: Partial<Proposta>) => void }) {
  /** `null` enquanto a pessoa não mexeu: vale o que veio marcado. */
  const [marcados, setMarcados] = useState<string[] | null>(null);
  const [janela, setJanela] = useState<Janela>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const campoDaDuvida = useRef<HTMLTextAreaElement>(null);
  const topo = useRef<HTMLDivElement>(null);
  const { itens, subtotal, desconto, total, faltaEscolher } = comEscolha(p, marcados);
  const dinheiro = (v: number) => formatarMoeda(v, p.moeda);
  const podeResponder = !p.decidido_em && !p.expirado;
  const empresa = p.empresa ?? "a empresa";

  const nova = (r: Proposta) => { trocar(r); setMarcados(null); };
  const falhou = (e: unknown) => { if (e instanceof ErroDaProposta && e.proposta) { nova(e.proposta); setJanela(null); setAviso(e.message); } };
  const enviar = useMutation<Proposta, Error, object>({
    mutationFn: (corpo) => responder(token, { ...corpo, revisao: p.revisao }),
    onSuccess: (r) => { nova(r); setJanela(null); setAviso(null); topo.current?.scrollIntoView({ behavior: "smooth" }); },
    onError: falhou,
  });
  const pagou = useMutation({ mutationFn: () => avisarQuePagou(token), onSuccess: nova, onError: (e: Error) => setAviso(e.message) });

  // Enquanto a página está aberta: resposta nova na conversa, e o aviso de que o orçamento mudou.
  const { data: relida } = useQuery({
    queryKey: ["orcamento-publico", token, "conversa"], queryFn: () => lerConversa(token), initialData: { conversa: p.conversa, status: p.status, revisao: p.revisao },
    staleTime: RELER_CONVERSA_MS, refetchInterval: RELER_CONVERSA_MS, retry: false,
  });
  const cache = useQueryClient();
  const guardarConversa = (c: typeof relida) => cache.setQueryData(["orcamento-publico", token, "conversa"], c);
  const mudou = relida.revisao !== p.revisao || relida.status !== p.status;
  useEffect(() => {
    if (!mudou || p.equipe) return;
    void lerProposta(token).then((r) => { trocar(r); setMarcados(null); setJanela(null); setAviso(r.decidido_em ? null : "O orçamento foi atualizado agora. Confira os valores."); }, () => { /* tenta na próxima releitura */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só quando muda de verdade
  }, [mudou]);

  const marcar = (id: string, marcado: boolean) => {
    const alternativa = itens.find((i) => i.id === id)?.tipo === "alternativa";
    const atuais = itens.filter((i) => i.escolhido && i.id !== id && !(alternativa && i.tipo === "alternativa")).map((i) => i.id);
    setMarcados(marcado ? [...atuais, id] : atuais);
  };
  const aprovar = () => {
    if (faltaEscolher) { document.getElementById("opcoes")?.scrollIntoView({ behavior: "smooth" }); return; }
    enviar.reset(); setJanela("aprovar");
  };
  const irParaDuvidas = () => { setJanela(null); setTimeout(() => { document.getElementById("duvidas")?.scrollIntoView({ behavior: "smooth" }); campoDaDuvida.current?.focus({ preventScroll: true }); }, 60); };
  const mandarDuvida = async (acao: "perguntar" | "renovar", m: { nome: string; texto: string }) => {
    try { guardarConversa(await perguntar(token, { acao, ...m })); return null; } catch (e) { return (e as Error).message; }
  };

  const resumo = (
    <dl className="space-y-2 text-sm tabular-nums">
      {desconto > 0 && (
        <>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Subtotal</dt><dd>{dinheiro(subtotal)}</dd></div>
          <div className="flex justify-between gap-4 text-success"><dt>Desconto</dt><dd>{dinheiro(-desconto)}</dd></div>
        </>
      )}
      <div className="flex items-baseline justify-between gap-4"><dt className="font-semibold">Total</dt><dd className="text-2xl font-semibold">{dinheiro(total)}</dd></div>
      {p.pagamento?.entrada && !p.decidido_em && <div className="flex justify-between gap-4 text-muted-foreground"><dt>Entrada de {p.pagamento.entrada}%</dt><dd>{dinheiro(Math.round(total * p.pagamento.entrada) / 100)}</dd></div>}
    </dl>
  );

  return (
    <div className="min-h-dvh bg-background pb-28 text-foreground lg:pb-12">
      {p.equipe && <p className="vx-nao-imprime bg-foreground px-4 py-2 text-center text-sm text-background">É assim que o cliente vê. A sua visita não conta e só ele pode responder.</p>}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6">
          {marca.logo && <LogoDaEmpresa marca={marca} nome={marca.larga ? empresa : ""} className={marca.larga ? "h-10 max-w-[11rem] px-2 py-1 shadow-none" : "h-10 w-10 p-0.5"} />}
          {!(marca.logo && marca.larga) && <span className="min-w-0 truncate font-semibold">{p.empresa}</span>}
          <Button variant="outline" className="ml-auto shrink-0" onClick={() => setJanela("documento")}><FileText aria-hidden="true" />Baixar PDF</Button>
        </div>
      </header>

      <main ref={topo} className="mx-auto max-w-5xl scroll-mt-4 px-4 pt-6 sm:px-6 sm:pt-10">
        <p className="text-sm text-muted-foreground">Orçamento {p.numero}{p.cliente && ` para ${p.cliente}`}</p>
        <h1 className="vx-titulo-tela mt-1 break-words">{p.titulo || (p.primeiro_nome ? `${p.primeiro_nome}, seu orçamento está pronto` : "Seu orçamento está pronto")}</h1>
        {!p.decidido_em && <Validade p={p} />}
        {aviso && <BarraDeMensagem tom="atencao" className="mt-4 pr-3">{aviso}</BarraDeMensagem>}

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {p.status === "aprovado" && <Aprovado proposta={p} aoAvisar={() => pagou.mutate()} avisando={pagou.isPending} />}
            {p.status === "recusado" && (
              <Recado titulo="Você recusou este orçamento" texto={p.motivo_recusa ? `Motivo: ${p.motivo_recusa}` : `Resposta de ${p.decidido_por}, em ${formatarData(p.decidido_em)}.`}>
                <Button variant="outline" onClick={irParaDuvidas}><MessageCircle aria-hidden="true" />Mudei de ideia</Button>
              </Recado>
            )}
            {!p.decidido_em && p.expirado && <Vencido empresa={empresa} aoPedir={(nome) => mandarDuvida("renovar", { nome, texto: "" })} pediu={relida.conversa.some((m) => m.autor === "cliente" && m.em > `${p.valido_ate}T`)} />}
            {!p.decidido_em && p.mensagem && (
              <section aria-label="Mensagem" className="rounded-xl bg-card p-4 shadow-card sm:p-6">
                <p className="whitespace-pre-line break-words leading-relaxed">{p.mensagem}</p>
                {p.responsavel && <p className="mt-3 text-sm font-semibold">{p.responsavel}</p>}
              </section>
            )}
            <Itens itens={itens} moeda={p.moeda} respondido={!!p.decidido_em} faltaEscolher={faltaEscolher} aoMarcar={marcar} />
            <section aria-label="Total" className="rounded-xl bg-card p-4 shadow-card sm:p-6 lg:hidden">{resumo}</section>
            {p.condicoes && (
              <section aria-label="Condições" className="rounded-xl bg-card p-4 shadow-card sm:p-6">
                <h2 className="vx-titulo-secao">Condições</h2>
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed">{p.condicoes}</p>
              </section>
            )}
            <Duvidas ref={campoDaDuvida} conversa={relida.conversa} empresa={empresa} soLeitura={p.equipe} aoEnviar={(m) => mandarDuvida("perguntar", m)} />
            {podeResponder && !p.equipe && <p className="text-center text-sm lg:hidden"><button type="button" onClick={() => { enviar.reset(); setJanela("recusar"); }} className={LINK}>Não quero este orçamento</button></p>}
            <Emitente p={p} />
          </div>

          <aside className="sticky top-6 hidden space-y-4 rounded-xl bg-card p-6 shadow-card lg:block">
            {resumo}
            {podeResponder && !p.equipe && (
              <>
                <Button size="lg" className="w-full" onClick={aprovar}>Aprovar</Button>
                {(p.pagamento?.pix || p.pagamento?.link) && <p className="text-center text-xs text-muted-foreground">{p.pagamento.pix ? "Depois você paga por Pix, se quiser." : "Depois você recebe o link para pagar."}</p>}
                <p className="flex justify-center gap-4 border-t border-border pt-4 text-sm">
                  <button type="button" onClick={irParaDuvidas} className={LINK}>Tirar uma dúvida</button>
                  <button type="button" onClick={() => { enviar.reset(); setJanela("recusar"); }} className={LINK}>Recusar</button>
                </p>
              </>
            )}
          </aside>
        </div>
      </main>

      {podeResponder && !p.equipe && (
        <div className="vx-nao-imprime fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-janela lg:hidden">
          <div className="mx-auto flex max-w-xl items-center gap-4">
            <p className="min-w-0 flex-1"><span className="block text-xs text-muted-foreground">Total</span><span className="block truncate text-lg font-semibold tabular-nums">{dinheiro(total)}</span></p>
            <Button size="lg" className="min-w-36" onClick={aprovar}>{faltaEscolher ? "Escolher opção" : "Aprovar"}</Button>
          </div>
        </div>
      )}

      <JanelaDeAprovar aberta={janela === "aprovar"} aoFechar={() => setJanela(null)} total={dinheiro(total)} pedirAssinatura={p.pedir_assinatura}
        enviando={enviar.isPending} erro={enviar.error?.message ?? null}
        aoEnviar={(d) => enviar.mutate({ decisao: "aprovado", escolhidos: itens.filter((i) => i.tipo !== "incluido" && i.escolhido).map((i) => i.id), ...d })} />
      <JanelaDeRecusar aberta={janela === "recusar"} aoFechar={() => setJanela(null)} aoPedirAjuste={irParaDuvidas}
        enviando={enviar.isPending} erro={enviar.error?.message ?? null} aoEnviar={(d) => enviar.mutate({ decisao: "recusado", ...d })} />
      <Dialog open={janela === "documento"} onOpenChange={(o) => !o && setJanela(null)}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-[900px]">
          <DialogHeader className="vx-nao-imprime"><DialogTitle>Orçamento {p.numero}</DialogTitle></DialogHeader>
          <DocumentoDeOrcamento dados={{
            numero: p.numero, titulo: p.titulo, situacao: p.expirado ? "expirado" : p.status, emitidoEm: p.emitido_em, validoAte: p.valido_ate, moeda: p.moeda,
            emitente: { ...p.emitente, nome: p.empresa ?? "" }, marca,
            destinatario: { cliente: p.cliente || p.titulo || `Orçamento ${p.numero}`, contato: p.contato }, responsavel: p.responsavel,
            itens: itens.filter((i) => i.escolhido), subtotal, desconto, total, condicoes: p.condicoes, token,
          }} aceite={p.comprovante && (
            <>
              <p>Aprovado por <strong>{p.comprovante.nome}</strong>{p.comprovante.documento && ` (${p.comprovante.documento})`} em {formatarDataHora(p.comprovante.em)}.</p>
              {p.comprovante.assinatura && <AssinaturaFeita assinatura={p.comprovante.assinatura} nome={p.comprovante.nome} className="my-2" />}
              <p>Código do comprovante: <span className="font-mono">{p.comprovante.codigo}</span></p>
            </>
          )} semprePorInteiro />
        </DialogContent>
      </Dialog>
    </div>
  );
}

const LINK = "min-h-control rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Validade({ p }: { p: Proposta }) {
  if (!p.valido_ate || p.expirado) return null;
  const dias = diasParaVencer(p.valido_ate) ?? 0;
  return (
    <p className={dias <= 2 ? "mt-2 flex items-center gap-1.5 text-sm text-warning" : "mt-2 flex items-center gap-1.5 text-sm text-muted-foreground"}>
      <Clock aria-hidden="true" className="h-4 w-4 shrink-0" />
      {dias <= 0 ? "Vale só até hoje" : `Vale até ${formatarDataPorExtenso(p.valido_ate)}${dias <= 15 ? `, ${dias === 1 ? "falta" : "faltam"} ${pluralizar(dias, "1 dia", `${dias} dias`)}` : ""}`}
    </p>
  );
}

function Recado({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <section className="rounded-xl bg-card p-6 text-center shadow-card">
      <h2 className="vx-titulo-painel">{titulo}</h2>
      <p className="mt-1 break-words text-sm text-muted-foreground">{texto}</p>
      {children && <div className="mt-4">{children}</div>}
    </section>
  );
}

/** Vencido não aprova, mas também não é beco: um toque pede o orçamento atualizado. */
function Vencido({ empresa, aoPedir, pediu }: { empresa: string; aoPedir: (nome: string) => Promise<string | null>; pediu: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  return (
    <Recado titulo="Este orçamento venceu" texto={pediu ? `Seu pedido já está com ${empresa}. A resposta aparece aqui embaixo, em dúvidas.` : "Os preços podem ter mudado. Peça um atualizado, sem compromisso."}>
      {!pediu && <Button disabled={pedindo} onClick={async () => { setPedindo(true); setErro(await aoPedir(nomeGuardado() || "Cliente")); setPedindo(false); }}>Pedir um atualizado</Button>}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </Recado>
  );
}

function Emitente({ p }: { p: Proposta }) {
  const e = p.emitente;
  const linhas = [e.razao_social, e.cnpj && `CNPJ ${formatarCnpj(e.cnpj)}`, e.endereco].filter(Boolean);
  if (linhas.length === 0 && !e.telefone && !e.email && !e.site) return null;
  return (
    <footer className="space-y-1 px-2 pt-2 text-center text-sm text-muted-foreground">
      {linhas.map((l) => <p key={l} className="break-words">{l}</p>)}
      <p className="flex flex-wrap justify-center gap-x-4">
        {e.telefone && <a className={LINK} href={`tel:${e.telefone.replace(/[^\d+]/g, "")}`}>{e.telefone}</a>}
        {e.email && <a className={LINK} href={`mailto:${e.email}`}>{e.email}</a>}
        {e.site && <a className={LINK} href={/^https?:\/\//i.test(e.site) ? e.site : `https://${e.site}`} target="_blank" rel="noopener noreferrer">{e.site}</a>}
      </p>
    </footer>
  );
}

/** O mesmo desenho da página: topo, título, itens, e a barra do total no celular. */
function Carregando() {
  return (
    <div role="status" aria-label="Abrindo o orçamento" className="min-h-dvh bg-background">
      <div className="border-b border-border bg-card"><div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6"><Skeleton className="h-10 w-10" /><Skeleton className="h-4 w-32" /></div></div>
      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-10">
        <Skeleton className="h-4 w-40" /><Skeleton className="mt-3 h-8 w-72 max-w-full" />
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="rounded-xl bg-card p-4 shadow-card sm:p-6">
            {[0, 1, 2].map((i) => <div key={i} className="flex items-start gap-3 py-4"><Skeleton className="h-16 w-16" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div><Skeleton className="h-4 w-20" /></div>)}
          </div>
          <div className="hidden space-y-4 rounded-xl bg-card p-6 shadow-card lg:block"><Skeleton className="h-8 w-full" /><Skeleton className="h-10 w-full" /></div>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 flex items-center gap-4 border-t border-border bg-card p-4 lg:hidden"><Skeleton className="h-8 w-32" /><Skeleton className="ml-auto h-10 w-36" /></div>
    </div>
  );
}
