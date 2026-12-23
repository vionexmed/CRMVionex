import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Package, Plus, Search, Upload } from "@/components/icones";
import {
  BarraDeFerramentas, CartaoDeIndicador, ConfirmarExclusao, GradeDeIndicadores, GradeDeRegistros, Pagina,
} from "@/components/padrao";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { VisoesDaLista } from "@/components/layout/ListaV1";
import { Paginacao } from "@/components/layout/Paginacao";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { CartaoDeProduto } from "@/components/produtos/CartaoDeProduto";
import { FormularioDeProduto } from "@/components/produtos/FormularioDeProduto";
import { ImportarProdutosModal } from "@/components/produtos/ImportarProdutosModal";
import { Button } from "@/components/ui/button";
import { useExcluirProduto, useMetricasDeProdutos, useProdutos } from "@/hooks/queries/useProdutos";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { produtosApi, type Produto } from "@/lib/api/produtos";
import { formatarMoedaInteira, normalizarBusca, pluralizar } from "@/lib/formato";
import {
  categoriaDoProduto, categoriasDoCatalogo, chaveDaCategoria, mesCurto, mesLongo, SEM_CATEGORIA,
} from "@/lib/produtos-catalogo";

const TODOS = "todos";
const POR_PAGINA = 48;

export default function Produtos() {
  const { orgId } = useOrg();
  const agir = useAcao();
  const { data: lista = [], isLoading, isError, refetch } = useProdutos();
  const { data: metricas } = useMetricasDeProdutos();
  const { mutateAsync: excluir } = useExcluirProduto();

  // Na ordem do cadastro, e os inativos por último: quem monta o catálogo começa pelo principal.
  const produtos = useMemo(
    () => [...lista].sort((a, b) => Number(b.ativo) - Number(a.ativo) || String(a.created_at).localeCompare(String(b.created_at))),
    [lista],
  );

  const [params, setParams] = useSearchParams();
  const busca = params.get("q") ?? "";
  const pedida = params.get("categoria");
  const [paginaPedida, setPagina] = useState(0);
  const mudar = (parte: Record<string, string | null>) => {
    setPagina(0);
    setParams((atual) => {
      const proximo = new URLSearchParams(atual);
      for (const [k, v] of Object.entries(parte)) { if (v) proximo.set(k, v); else proximo.delete(k); }
      return proximo;
    }, { replace: true });
  };

  /** `null` = fechado. */
  const [emEdicao, setEmEdicao] = useState<Produto | "novo" | null>(null);
  const [excluindo, setExcluindo] = useState<{ produto: Produto; citacoes: number } | null>(null);
  const [importando, setImportando] = useState(false);

  const categorias = useMemo(() => categoriasDoCatalogo(produtos), [produtos]);
  const visoes = useMemo(() => {
    const quantos = new Map<string, number>();
    for (const p of produtos) { const c = chaveDaCategoria(categoriaDoProduto(p)); quantos.set(c, (quantos.get(c) ?? 0) + 1); }
    return [
      { valor: TODOS, rotulo: "Todos", contagem: produtos.length },
      ...categorias.map((c) => ({ valor: c.chave, rotulo: c.rotulo, contagem: quantos.get(c.chave) ?? 0 })),
    ];
  }, [categorias, produtos]);
  // Sem a categoria pedida (esvaziou ao reclassificar) volta para Todos.
  const categoria = pedida && visoes.some((v) => v.valor === pedida) ? pedida : TODOS;

  const visiveis = useMemo(() => {
    const palavras = normalizarBusca(busca).split(/\s+/).filter(Boolean);
    return produtos.filter((p) => {
      if (categoria !== TODOS && chaveDaCategoria(categoriaDoProduto(p)) !== categoria) return false;
      const texto = normalizarBusca([p.nome, p.sku, p.descricao, p.categoria].filter(Boolean).join(" "));
      return palavras.every((t) => texto.includes(t));
    });
  }, [produtos, categoria, busca]);

  const totalPaginas = Math.ceil(visiveis.length / POR_PAGINA);
  const pagina = Math.min(paginaPedida, Math.max(0, totalPaginas - 1));
  const porProduto = useMemo(() => new Map((metricas?.por_produto ?? []).map((m) => [m.produto_id, m])), [metricas]);

  /** O orçamento não vai embora com o produto, mas quem apaga merece saber quantos o citam. */
  const pedirExclusao = (produto: Produto): void => void agir(
    async () => setExcluindo({ produto, citacoes: await produtosApi.contarVinculos(produto.id) }),
    { erro: "Não deu para verificar os orçamentos deste produto" },
  );

  if (!orgId) return <SemOrganizacao />;

  const agora = new Date();
  const mes = mesCurto(agora);
  const ativos = produtos.filter((p) => p.ativo).length;
  const inativos = produtos.length - ativos;
  const mais = metricas?.mais_vendido ?? null;
  const vazia = !isLoading && !isError && produtos.length === 0;

  return (
    <Pagina
      preencher
      className="max-md:h-auto max-md:flex-none"
      titulo="Produtos"
      acao={
        <>
          <Button variant="outline" onClick={() => setImportando(true)}><Upload aria-hidden="true" />Importar</Button>
          <Button onClick={() => setEmEdicao("novo")}><Plus aria-hidden="true" />Novo produto</Button>
        </>
      }
    >
      {!isLoading && !isError && !vazia && (
        <>
          <div role="group" aria-label="Resumo do catálogo" className="shrink-0">
            <GradeDeIndicadores>
              <CartaoDeIndicador rotulo="Produtos ativos" valor={ativos} subtexto={`${inativos} ${pluralizar(inativos, "inativo")}`} />
              <CartaoDeIndicador rotulo="Receita recorrente" valor={metricas ? formatarMoedaInteira(metricas.receita_recorrente) : "Sem dados"} subtexto="por mês" />
              <CartaoDeIndicador
                rotulo="Mais vendido" valor={mais?.nome ?? "Sem dados"}
                subtexto={mais ? `${mais.clientes} ${pluralizar(mais.clientes, "cliente")}, ${mais.vendas_mes} ${pluralizar(mais.vendas_mes, "venda")} em ${mesLongo(agora)}` : "Sem orçamento aprovado"}
              />
              <CartaoDeIndicador rotulo="Ticket médio" valor={metricas?.ticket_medio != null ? formatarMoedaInteira(metricas.ticket_medio) : "Sem dados"} subtexto="por negócio ganho" />
            </GradeDeIndicadores>
          </div>
          {visoes.length > 2 && (
            <VisoesDaLista rotulo="Categorias de produto" visoes={visoes} valor={categoria} onChange={(v) => mudar({ categoria: v === TODOS ? null : v })} />
          )}
          <BarraDeFerramentas
            busca={{ valor: busca, onChange: (q) => mudar({ q: q || null }), placeholder: "Nome, código ou categoria", rotulo: "Buscar produtos" }}
            contador={visiveis.length}
          />
        </>
      )}

      <div className="flex min-h-0 flex-1 flex-col max-md:flex-none">
        {isLoading ? <LoadingState linhas={8} />
          : isError ? <ErrorState descricao="Não deu para carregar o catálogo." onTentarNovamente={() => void refetch()} />
            : vazia ? (
              <EmptyState
                icone={Package} titulo="Nenhum produto cadastrado" descricao="Cadastre o que você vende para montar orçamentos a partir do catálogo."
                acao={<Button onClick={() => setEmEdicao("novo")}><Plus aria-hidden="true" />Novo produto</Button>}
              />
            ) : visiveis.length === 0 ? (
              <EmptyState icone={Search} titulo="Nenhum produto encontrado" acao={<Button variant="outline" onClick={() => mudar({ q: null, categoria: null })}>Ver todos</Button>} />
            ) : (
              <GradeDeRegistros>
                {visiveis.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((p) => {
                  const cat = categoriaDoProduto(p);
                  return (
                    <CartaoDeProduto
                      key={p.id} produto={p} categoria={cat === SEM_CATEGORIA ? "" : cat} mes={mes}
                      maisVendido={mais?.produto_id === p.id} metricas={porProduto.get(p.id)}
                      aoAbrir={setEmEdicao} aoExcluir={pedirExclusao}
                    />
                  );
                })}
              </GradeDeRegistros>
            )}
      </div>

      <div className="shrink-0">
        <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={visiveis.length} unidade="produto" onMudar={setPagina} />
      </div>

      <FormularioDeProduto
        aberto={emEdicao !== null} produto={emEdicao === "novo" ? null : emEdicao}
        categorias={categorias.filter((c) => c.chave !== chaveDaCategoria(SEM_CATEGORIA)).map((c) => c.rotulo)}
        aoFechar={() => setEmEdicao(null)} aoExcluir={pedirExclusao}
      />
      <ImportarProdutosModal aberto={importando} aoFechar={() => setImportando(false)} existentes={produtos} />
      <ConfirmarExclusao
        aberto={!!excluindo} titulo={`Excluir “${excluindo?.produto.nome}”?`} onFechar={() => setExcluindo(null)}
        onConfirmar={async () => {
          if (excluindo && await agir(() => excluir(excluindo.produto.id), { ok: "Produto excluído", erro: "Não deu para excluir o produto" })) {
            setExcluindo(null); setEmEdicao(null);
          }
        }}
      >
        {excluindo?.citacoes
          ? `${excluindo.citacoes} ${pluralizar(excluindo.citacoes, "item", "itens")} de orçamento ${excluindo.citacoes === 1 ? "usa" : "usam"} este produto e ${excluindo.citacoes === 1 ? "mantém" : "mantêm"} o nome e o preço ofertados. Para só parar de vender, desative-o.`
          : "Nenhum orçamento usa este produto. Não dá para desfazer."}
      </ConfirmarExclusao>
    </Pagina>
  );
}
