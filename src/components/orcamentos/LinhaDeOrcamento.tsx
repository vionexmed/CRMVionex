import { SeloDeOrcamento } from "@/components/orcamentos/SeloDeOrcamento";
import type { OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { formatarMoeda } from "@/lib/formato";
import { clienteDoOrcamento, codigoDoOrcamento, totalDe } from "@/lib/orcamento-resumo";

/**
 * Um orçamento em duas linhas: a lista no celular e a seção dentro do negócio.
 *
 * O total é SOMADO dos itens, e não lido de uma coluna: um número gravado e um somado
 * divergem no dia em que alguém edita um item e a gravação do total falha.
 */
export function LinhaDeOrcamento({ orcamento: o, aoAbrir, noNegocio = false }: {
  orcamento: OrcamentoComRelacoes;
  aoAbrir: (o: OrcamentoComRelacoes) => void;
  /** Dentro do negócio o cliente já está na tela: o que distingue um do outro é o título. */
  noNegocio?: boolean;
}) {
  const { nome, apoio } = clienteDoOrcamento(o);
  const codigo = codigoDoOrcamento(o.numero);
  return (
    <li>
      <button
        type="button" onClick={() => aoAbrir(o)}
        className="flex min-h-14 w-full items-center gap-3 px-[var(--respiro)] py-2.5 text-left hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{noNegocio ? o.titulo || codigo : nome}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {noNegocio ? (o.titulo ? codigo : nome) : [codigo, apoio].filter((x) => x && x !== "—").join(" · ")}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-sm font-semibold tabular-nums">{formatarMoeda(totalDe(o), o.moeda)}</span>
          <SeloDeOrcamento orcamento={o} className="text-xs" />
        </span>
      </button>
    </li>
  );
}
