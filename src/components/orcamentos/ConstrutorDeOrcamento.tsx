import { useMemo, useState, type FormEvent } from "react";
import { Loader2 } from "@/components/icones";
import { Campo, CampoDeValor, SeletorComBusca } from "@/components/padrao";
import { SeletorDeContato } from "@/components/crm/SeletorDeContato";
import { EditorDeItens } from "@/components/orcamentos/EditorDeItens";
import { NoLinkDoCliente } from "@/components/orcamentos/NoLinkDoCliente";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAllContacts } from "@/hooks/queries/useContacts";
import { useDealsPicker } from "@/hooks/queries/useDeals";
import { useOrcamentoModelos } from "@/hooks/queries/useOrcamentoModelos";
import { useCriarOrcamento, useEditarOrcamento } from "@/hooks/queries/useOrcamentos";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useToast } from "@/hooks/use-toast";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import type { ItemNovo, OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarMoeda, MOEDAS } from "@/lib/formato";
import { totaisDoOrcamento } from "@/lib/orcamento-calculo";
import { validadeEmDias } from "@/lib/orcamento-modelos";
import { codigoDoOrcamento } from "@/lib/orcamento-resumo";
import { paraCalculo, paraEdicao, paraGravar, problemaNosItens, type ItemEmEdicao } from "@/lib/orcamento-itens";
import { noLinkDe, paraGravarNoLink, problemasNoLink } from "@/lib/orcamento-no-link";

/** De onde um orçamento NOVO copia o conteúdo: um modelo ou outro orçamento. */
export type BaseDeOrcamento = {
  titulo: string | null;
  itens: (Omit<ItemNovo, "descricao" | "tipo"> & { descricao?: string | null; tipo?: string })[];
  validade_dias: number | null;
  desconto: number;
  condicoes: string | null;
  observacoes: string | null;
  mensagem?: string | null;
  pedir_assinatura?: boolean;
  pagamento?: unknown;
  moeda?: string;
  contact_id?: string | null;
  deal_id?: string | null;
};

type Alvo = {
  /** Com orçamento, edita; sem, cria. */
  orcamento?: OrcamentoComRelacoes | null;
  base?: BaseDeOrcamento | null;
  /** O negócio de onde o construtor foi aberto: já vem escolhido e não se troca. */
  dealId?: string | null;
  contactIdInicial?: string | null;
  /** O orçamento recém-criado, para a tela abri-lo e oferecer o envio. */
  aoCriar?: (id: string) => void;
};

/** Criar e editar orçamento. */
export function ConstrutorDeOrcamento({ aberto, aoFechar, ...props }: Alvo & { aberto: boolean; aoFechar: () => void }) {
  const alvo = useEnquantoAberto(aberto, props);
  const fechamento = useFechamento(aoFechar);
  return (
    <>
      <Dialog open={aberto} onOpenChange={(o) => !o && fechamento.fechar()}>
        <DialogContent className="sm:max-w-4xl">
          <Formulario {...alvo} aoFechar={aoFechar} fechamento={fechamento} />
        </DialogContent>
      </Dialog>
      {fechamento.pergunta}
    </>
  );
}

const NENHUM = "none";
const idOuNulo = (v: string) => (v && v !== NENHUM ? v : null);

/** Só existe com o diálogo aberto: abrir de novo é sempre um formulário novo. */
function Formulario({ orcamento, base, dealId, contactIdInicial, aoCriar, aoFechar, fechamento }: Alvo & { aoFechar: () => void; fechamento: Fechamento }) {
  const { toast } = useToast();
  const { data: contatos = [] } = useAllContacts();
  const { data: negocios = [] } = useDealsPicker();
  const { data: modelos = [] } = useOrcamentoModelos();
  const { data: organizacao } = useOrganizacao();
  const { mutateAsync: criar } = useCriarOrcamento();
  const { mutateAsync: editar } = useEditarOrcamento();

  const origem = orcamento ?? base ?? null;
  const [titulo, setTitulo] = useState(origem?.titulo ?? "");
  const [contactId, setContactId] = useState(origem?.contact_id ?? contactIdInicial ?? NENHUM);
  const [negocioId, setNegocioId] = useState(origem?.deal_id ?? dealId ?? NENHUM);
  const [validoAte, setValidoAte] = useState(orcamento ? orcamento.valido_ate ?? "" : validadeEmDias(base?.validade_dias));
  /** `null` até alguém escolher: assim vale a moeda da empresa, que chega depois do primeiro desenho. */
  const [moedaEscolhida, setMoeda] = useState<string | null>(origem?.moeda ?? (base ? "BRL" : null));
  const [desconto, setDesconto] = useState<number | null>(Number(origem?.desconto) || null);
  const [condicoes, setCondicoes] = useState(origem?.condicoes ?? "");
  const [observacoes, setObservacoes] = useState(origem?.observacoes ?? "");
  const [noLink, setNoLink] = useState(() => noLinkDe(origem));
  const [itens, setItens] = useState<ItemEmEdicao[]>(() => (origem?.itens ?? []).map(paraEdicao));
  const [modelo, setModelo] = useState("");
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useRascunho(fechamento, { titulo, contactId, negocioId, validoAte, moedaEscolhida, desconto, condicoes, observacoes, noLink, itens }, { ocupado: salvando });

  const moedaDaEmpresa = organizacao?.settings.currency;
  const moeda = moedaEscolhida ?? (typeof moedaDaEmpresa === "string" ? moedaDaEmpresa : "BRL");
  const totais = useMemo(() => totaisDoOrcamento(itens.map(paraCalculo), desconto ?? 0), [itens, desconto]);
  const problema = problemaNosItens(itens);
  const problemaNoLink = Object.values(problemasNoLink(noLink)).find(Boolean);

  // Com o contato escolhido, só os negócios dele: ligar a proposta ao negócio de outra pessoa é engano.
  const opcoesDeNegocio = useMemo(() => {
    const contato = idOuNulo(contactId);
    return negocios
      .filter((d) => !contato || d.contact_id === contato || d.id === negocioId)
      .map((d) => ({ valor: d.id, rotulo: d.title }));
  }, [negocios, contactId, negocioId]);

  const trocarContato = (id: string) => {
    setContactId(id);
    const negocio = negocios.find((d) => d.id === negocioId);
    if (!dealId && negocio?.contact_id && idOuNulo(id) && negocio.contact_id !== id) setNegocioId(NENHUM);
  };
  const trocarNegocio = (id: string) => {
    setNegocioId(id);
    const doNegocio = negocios.find((d) => d.id === id)?.contact_id;
    if (doNegocio && !idOuNulo(contactId)) setContactId(doNegocio);
  };

  const usarModelo = (id: string) => {
    const m = modelos.find((x) => x.id === id);
    if (!m) return;
    setModelo(id);
    setTitulo(m.titulo ?? titulo);
    setValidoAte(validadeEmDias(m.validade_dias));
    setMoeda("BRL");
    setDesconto(Number(m.desconto) || null);
    setCondicoes(m.condicoes ?? "");
    setObservacoes(m.observacoes ?? "");
    setNoLink(noLinkDe(m));
    setItens(m.itens.map(paraEdicao));
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    if (problema || problemaNoLink) { setTentou(true); return; }
    const contact_id = idOuNulo(contactId);
    const dados = {
      titulo: titulo.trim() || null,
      contact_id,
      company_id: contatos.find((c) => c.id === contact_id)?.company_id ?? null,
      deal_id: idOuNulo(negocioId),
      valido_ate: validoAte || null,
      moeda,
      desconto: totais.desconto,
      observacoes: observacoes.trim() || null,
      condicoes: condicoes.trim() || null,
      ...paraGravarNoLink(noLink),
    };
    setSalvando(true);
    try {
      if (orcamento) {
        await editar({ id: orcamento.id, revisao: orcamento.revisao, patch: dados, itens: itens.map(paraGravar) });
        toast({ title: `${codigoDoOrcamento(orcamento.numero)} atualizado` });
      } else {
        const novo = await criar({ dados, itens: itens.map(paraGravar) });
        toast({ title: `${codigoDoOrcamento(novo.numero)} criado` });
        aoCriar?.(novo.id);
      }
      aoFechar();
    } catch (erro) {
      setSalvando(false);
      toast({ title: "Não foi possível salvar o orçamento", description: mensagemErro(erro), variant: "destructive" });
    }
  };

  return (
    <form onSubmit={salvar} noValidate className="flex min-w-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle>{orcamento ? `Editar ${codigoDoOrcamento(orcamento.numero)}` : "Novo orçamento"}</DialogTitle>
        <DialogDescription className="sr-only">Cliente, itens, condições e total do orçamento.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        {!orcamento && modelos.length > 0 && (itens.length === 0 || modelo) && (
          <Campo rotulo="Começar de um modelo" className="sm:col-span-2">
            {(p) => (
              <Select value={modelo} onValueChange={usarModelo}>
                <SelectTrigger {...p}><SelectValue placeholder="Escolher modelo" /></SelectTrigger>
                <SelectContent>{modelos.map((m) => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Campo>
        )}
        {/* Sem contato o orçamento funciona igual, só não entra no histórico de ninguém. */}
        <Campo rotulo="Cliente" ajuda={idOuNulo(contactId) ? undefined : "Sem contato, a resposta não aparece no histórico do cliente."}>
          {(p) => <SeletorDeContato id={p.id} contatos={contatos} valor={contactId} aoMudar={trocarContato} permitirNenhum rotuloNenhum="Sem contato" />}
        </Campo>
        <Campo rotulo="Título">
          <Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Projeto com instalação" />
        </Campo>
        {!dealId && (
          <Campo rotulo="Negócio">
            {(p) => (
              <SeletorComBusca
                id={p.id} opcoes={opcoesDeNegocio} valor={negocioId} aoMudar={trocarNegocio}
                permitirNenhum textoDaBusca="Buscar negócio" textoVazio="Nenhum negócio encontrado."
              />
            )}
          </Campo>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Válido até"><Input type="date" value={validoAte} onChange={(e) => setValidoAte(e.target.value)} /></Campo>
          <Campo rotulo="Moeda">
            {(p) => (
              <Select value={moeda} onValueChange={setMoeda}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{MOEDAS.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Campo>
        </div>
      </div>

      <div className="space-y-2">
        <EditorDeItens itens={itens} onChange={setItens} moeda={moeda} aoMudarMoeda={setMoeda} />
        {tentou && problema && <p role="alert" className="text-sm text-destructive">{problema}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-6 max-md:order-last">
          <NoLinkDoCliente valor={noLink} onChange={setNoLink} moeda={moeda} tentou={tentou} />
          <Campo rotulo="Condições" ajuda="O cliente lê no orçamento.">
            <Textarea value={condicoes} onChange={(e) => setCondicoes(e.target.value)} rows={3} placeholder="Ex.: Pagamento em 2 parcelas, entrega em 30 dias" />
          </Campo>
          <Campo rotulo="Observação interna" ajuda="Só a equipe vê.">
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </Campo>
        </div>
        <Totais subtotal={totais.subtotal} descontoAplicado={totais.desconto} total={totais.total} moeda={moeda} desconto={desconto} aoMudar={setDesconto} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={salvando}>Cancelar</Button>
        <Button type="submit" disabled={salvando}>
          {salvando && <Loader2 aria-hidden="true" className="animate-spin" />}{orcamento ? "Salvar" : "Criar orçamento"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Subtotal, desconto geral e total, no orçamento e no modelo. */
export function Totais({ subtotal, descontoAplicado, total, moeda, desconto, aoMudar }: {
  subtotal: number;
  descontoAplicado: number;
  total: number;
  moeda: string;
  /** O que foi digitado; o aplicado para no subtotal, para o total nunca ficar negativo. */
  desconto: number | null;
  aoMudar: (v: number | null) => void;
}) {
  const passou = (desconto ?? 0) > subtotal;
  return (
    <div className="h-fit space-y-3 rounded-lg bg-surface-2 p-4 text-sm">
      <p className="flex justify-between gap-3"><span className="text-muted-foreground">Subtotal</span><span className="tabular-nums">{formatarMoeda(subtotal, moeda)}</span></p>
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">Desconto</span>
        <div className="w-32"><CampoDeValor aria-label="Desconto geral" moeda={moeda} valor={desconto} onChange={aoMudar} aria-invalid={passou || undefined} /></div>
      </div>
      {passou && <p className="text-xs text-warning">Maior que o subtotal: vale {formatarMoeda(descontoAplicado, moeda)}.</p>}
      <p className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
        <span className="font-semibold">Total</span><span className="text-xl font-semibold tabular-nums">{formatarMoeda(total, moeda)}</span>
      </p>
    </div>
  );
}
