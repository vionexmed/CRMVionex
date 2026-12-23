import { useMemo, useState, type FormEvent } from "react";
import { FileText, Loader2, Pencil, Plus, Trash2 } from "@/components/icones";
import { Campo, ConfirmarExclusao, MenuDeLinha } from "@/components/padrao";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Totais } from "@/components/orcamentos/ConstrutorDeOrcamento";
import { EditorDeItens } from "@/components/orcamentos/EditorDeItens";
import { NoLinkDoCliente } from "@/components/orcamentos/NoLinkDoCliente";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useExcluirModelo, useOrcamentoModelos, useSalvarModelo } from "@/hooks/queries/useOrcamentoModelos";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import type { OrcamentoModelo } from "@/lib/api/orcamento-modelos";
import { formatarMoeda, lerNumero, pluralizar } from "@/lib/formato";
import { totaisDoOrcamento } from "@/lib/orcamento-calculo";
import type { ItemDeModelo } from "@/lib/orcamento-modelos";
import { paraCalculo, paraEdicao, paraGravar, problemaNosItens, type ItemEmEdicao } from "@/lib/orcamento-itens";
import { noLinkDe, paraGravarNoLink, problemasNoLink } from "@/lib/orcamento-no-link";

/** Valores com que o formulário abre: de um modelo existente ou de um orçamento. */
export type ModeloInicial = {
  id?: string;
  nome: string;
  titulo: string | null;
  itens: ItemDeModelo[];
  validade_dias: number | null;
  desconto: number;
  condicoes: string | null;
  observacoes: string | null;
  mensagem?: string | null;
  pedir_assinatura?: boolean;
  pagamento?: unknown;
};

const MODELO_VAZIO: ModeloInicial = {
  nome: "", titulo: null, itens: [], validade_dias: 30, desconto: 0, condicoes: null, observacoes: null,
};

/**
 * Cria ou edita um modelo. Serve também ao "Salvar como modelo": abre já preenchido com o
 * orçamento, só sem nome. A tabela não guarda moeda, então modelo é sempre em real.
 */
export function FormularioDeModelo({ inicial, aoFechar }: { inicial: ModeloInicial | null; aoFechar: () => void }) {
  const modelo = useEnquantoAberto(!!inicial, inicial);
  const fechamento = useFechamento(aoFechar);
  return (
    <>
      <Dialog open={!!inicial} onOpenChange={(o) => !o && fechamento.fechar()}>
        <DialogContent className="sm:max-w-4xl">
          {modelo && <Formulario modelo={modelo} aoFechar={aoFechar} fechamento={fechamento} />}
        </DialogContent>
      </Dialog>
      {fechamento.pergunta}
    </>
  );
}

function Formulario({ modelo, aoFechar, fechamento }: { modelo: ModeloInicial; aoFechar: () => void; fechamento: Fechamento }) {
  const agir = useAcao();
  const { mutateAsync: gravar } = useSalvarModelo();
  const [nome, setNome] = useState(modelo.nome);
  const [titulo, setTitulo] = useState(modelo.titulo ?? "");
  const [validade, setValidade] = useState(modelo.validade_dias ? String(modelo.validade_dias) : "");
  const [desconto, setDesconto] = useState<number | null>(modelo.desconto || null);
  const [condicoes, setCondicoes] = useState(modelo.condicoes ?? "");
  const [observacoes, setObservacoes] = useState(modelo.observacoes ?? "");
  const [noLink, setNoLink] = useState(() => noLinkDe(modelo));
  const [itens, setItens] = useState<ItemEmEdicao[]>(() => modelo.itens.map(paraEdicao));
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  useRascunho(fechamento, { nome, titulo, validade, desconto, condicoes, observacoes, noLink, itens }, { ocupado: salvando });

  const totais = useMemo(() => totaisDoOrcamento(itens.map(paraCalculo), desconto ?? 0), [itens, desconto]);
  const dias = validade.trim() ? lerNumero(validade) : null;
  const erros = {
    nome: nome.trim() ? null : "Dê um nome ao modelo.",
    validade: !validade.trim() || (dias !== null && Number.isInteger(dias) && dias >= 1 && dias <= 365) ? null : "De 1 a 365 dias.",
    itens: problemaNosItens(itens),
    noLink: Object.values(problemasNoLink(noLink)).find(Boolean) ?? null,
  };

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (salvando) return;
    if (Object.values(erros).some(Boolean)) { setTentou(true); return; }
    setSalvando(true);
    const ok = await agir(() => gravar({
      id: modelo.id,
      dados: {
        nome: nome.trim(), titulo: titulo.trim() || null, itens: itens.map(paraGravar), validade_dias: dias,
        desconto: totais.desconto, condicoes: condicoes.trim() || null, observacoes: observacoes.trim() || null, ...paraGravarNoLink(noLink),
      },
    }), { ok: modelo.id ? "Modelo atualizado" : "Modelo salvo", erro: "Não foi possível salvar o modelo" });
    if (ok) aoFechar(); else setSalvando(false);
  };

  return (
    <form onSubmit={salvar} noValidate className="flex min-w-0 flex-col gap-6">
      <DialogHeader>
        <DialogTitle>{modelo.id ? "Editar modelo" : "Novo modelo"}</DialogTitle>
        <DialogDescription>Os preços são copiados: mudar o catálogo depois não altera o modelo.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem]">
        <Campo rotulo="Nome do modelo" erro={tentou ? erros.nome : null}>
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Plano anual com implantação" />
        </Campo>
        <Campo rotulo="Título do orçamento"><Input value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Campo>
        <Campo rotulo="Validade (dias)" erro={tentou ? erros.validade : null}>
          <Input value={validade} onChange={(e) => setValidade(e.target.value)} inputMode="numeric" className="tabular-nums" />
        </Campo>
      </div>

      <div className="space-y-2">
        <EditorDeItens itens={itens} onChange={setItens} moeda="BRL" />
        {tentou && erros.itens && <p role="alert" className="text-sm text-destructive">{erros.itens}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-6 max-md:order-last">
          <NoLinkDoCliente valor={noLink} onChange={setNoLink} moeda="BRL" tentou={tentou} />
          <Campo rotulo="Condições" ajuda="O cliente lê no orçamento.">
            <Textarea value={condicoes} onChange={(e) => setCondicoes(e.target.value)} rows={3} />
          </Campo>
          <Campo rotulo="Observação interna" ajuda="Só a equipe vê.">
            <Textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} />
          </Campo>
        </div>
        <Totais subtotal={totais.subtotal} descontoAplicado={totais.desconto} total={totais.total} moeda="BRL" desconto={desconto} aoMudar={setDesconto} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={salvando}>Cancelar</Button>
        <Button type="submit" disabled={salvando}>
          {salvando && <Loader2 aria-hidden="true" className="animate-spin" />}{modelo.id ? "Salvar" : "Salvar modelo"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A lista de modelos: usar, editar, excluir, criar. */
export function ModelosDeOrcamento({ aberto, aoFechar, aoUsar }: {
  aberto: boolean;
  aoFechar: () => void;
  /** Abre o construtor de orçamento já com este modelo. */
  aoUsar: (m: OrcamentoModelo) => void;
}) {
  const agir = useAcao();
  const { data: modelos = [], isLoading, isError, refetch } = useOrcamentoModelos();
  const { mutateAsync: excluir } = useExcluirModelo();
  const [editando, setEditando] = useState<ModeloInicial | null>(null);
  const [apagando, setApagando] = useState<OrcamentoModelo | null>(null);

  return (
    <>
      <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Modelos de orçamento</DialogTitle>
            <DialogDescription>O orçamento nasce preenchido e continua editável.</DialogDescription>
          </DialogHeader>
          {isLoading ? <LoadingState linhas={3} />
            : isError ? <ErrorState descricao="" onTentarNovamente={() => void refetch()} className="py-6" />
              : modelos.length === 0 ? (
                <EmptyState
                  icone={FileText} titulo="Nenhum modelo ainda" className="py-8"
                  descricao="Crie um aqui ou use “Salvar como modelo” num orçamento pronto."
                />
              ) : (
                <ul className="-mx-2">
                  {modelos.map((m) => (
                    <li key={m.id} className="flex min-h-row items-center gap-2 rounded-md py-1.5 pl-2 pr-1 hover:bg-secondary/60">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{m.nome}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {m.itens.length} {pluralizar(m.itens.length, "item", "itens")}, {formatarMoeda(totaisDoOrcamento(m.itens, Number(m.desconto) || 0).total)}
                          {m.validade_dias ? `, vale ${m.validade_dias} ${pluralizar(m.validade_dias, "dia")}` : ""}
                        </p>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => { aoFechar(); aoUsar(m); }}>Usar</Button>
                      <MenuDeLinha
                        rotulo={`Ações de ${m.nome}`}
                        acoes={[
                          { rotulo: "Editar", icone: <Pencil aria-hidden="true" />, onSelect: () => setEditando(m) },
                          { rotulo: "Excluir", icone: <Trash2 aria-hidden="true" />, onSelect: () => setApagando(m), destrutiva: true },
                        ]}
                      />
                    </li>
                  ))}
                </ul>
              )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditando(MODELO_VAZIO)}><Plus aria-hidden="true" />Novo modelo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FormularioDeModelo inicial={editando} aoFechar={() => setEditando(null)} />

      <ConfirmarExclusao
        aberto={!!apagando} titulo={`Excluir “${apagando?.nome}”?`} onFechar={() => setApagando(null)}
        onConfirmar={async () => {
          if (apagando && await agir(() => excluir(apagando.id), { ok: "Modelo excluído", erro: "Não foi possível excluir o modelo" })) setApagando(null);
        }}
      >
        Os orçamentos já criados com ele continuam como estão.
      </ConfirmarExclusao>
    </>
  );
}
