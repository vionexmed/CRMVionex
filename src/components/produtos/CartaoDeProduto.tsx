import { Eye, EyeOff, Package, Pencil, Trash2 } from "@/components/icones";
import { MenuDeLinha } from "@/components/padrao";
import { useAtualizarProduto } from "@/hooks/queries/useProdutos";
import { useAcao } from "@/hooks/useAcao";
import type { Produto } from "@/lib/api/produtos";
import { formatarMoeda, formatarMoedaInteira } from "@/lib/formato";
import { ROTULO_DO_TIPO, resumoDeVendas, tipoDoProduto, unidadeDoPreco } from "@/lib/produtos-catalogo";
import { cn } from "@/lib/utils";

/**
 * Um produto do catálogo. O inativo continua na lista, que é o único jeito de reativá-lo.
 *
 * O nome é o botão e cobre o cartão inteiro (`after:inset-0`): abre com o mouse em qualquer
 * ponto e com o teclado, e ainda deixa o menu "…" existir por cima.
 */
export function CartaoDeProduto({ produto: p, categoria, maisVendido, metricas, mes, aoAbrir, aoExcluir }: {
  produto: Produto;
  /** Vazio quando a pessoa não classificou. */
  categoria: string;
  maisVendido?: boolean;
  metricas?: { clientes: number; vendas_mes: number };
  /** Mês curto ("out") do texto de vendas. */
  mes: string;
  aoAbrir: (p: Produto) => void;
  aoExcluir: (p: Produto) => void;
}) {
  const agir = useAcao();
  const { mutateAsync: atualizar } = useAtualizarProduto();
  const tipo = tipoDoProduto(p);
  const preco = Number(p.preco);
  const alternar = () => agir(
    () => atualizar({ id: p.id, patch: { ativo: !p.ativo } }),
    { ok: p.ativo ? `${p.nome} desativado` : `${p.nome} ativado`, erro: "Não foi possível alterar o produto" },
  );

  return (
    <article className="vx-card relative flex min-w-0 flex-col vx-respiro rounded-lg bg-card transition-shadow">
      <div className="flex items-start gap-3">
        {p.foto_url
          ? <img src={p.foto_url} alt="" loading="lazy" className={cn("h-12 w-12 shrink-0 rounded-md border border-border bg-white object-contain", !p.ativo && "opacity-60")} />
          : <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground"><Package className="h-5 w-5" /></span>}
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-words vx-titulo-item">
            <button type="button" onClick={() => aoAbrir(p)} className="text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">{p.nome}</button>
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{[categoria, ROTULO_DO_TIPO[tipo]].filter(Boolean).join(" · ")}</p>
        </div>
        <MenuDeLinha
          rotulo={`Ações de ${p.nome}`} className="relative z-[1] -mr-2 -mt-1"
          acoes={[
            { rotulo: "Editar", icone: <Pencil aria-hidden="true" />, onSelect: () => aoAbrir(p) },
            { rotulo: p.ativo ? "Desativar" : "Ativar", icone: p.ativo ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />, onSelect: () => void alternar() },
            { rotulo: "Excluir", icone: <Trash2 aria-hidden="true" />, onSelect: () => aoExcluir(p), destrutiva: true },
          ]}
        />
      </div>

      {p.descricao && <p className="mt-3 line-clamp-2 text-xs text-muted-foreground">{p.descricao}</p>}

      <p className={cn("mt-auto truncate pt-4 text-xl font-semibold tabular-nums", !p.ativo && "text-muted-foreground")}>
        {Number.isInteger(preco) ? formatarMoedaInteira(preco, p.moeda) : formatarMoeda(preco, p.moeda)}
        <span className="ml-1 text-xs font-normal text-muted-foreground">{unidadeDoPreco(p.unidade)}</span>
      </p>
      <p className="mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="truncate">{p.ativo ? resumoDeVendas(p, tipo, metricas, mes) : "Fora dos orçamentos novos"}</span>
        {!p.ativo ? <span className="shrink-0 font-semibold">Inativo</span>
          : maisVendido && <span className="shrink-0 font-semibold text-foreground">Mais vendido</span>}
      </p>
    </article>
  );
}
