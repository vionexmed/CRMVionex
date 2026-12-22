import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, Plus, Receipt, Search } from "@/components/icones";
import { BarraDeFerramentas, BarraDeMensagem, CartaoDeIndicador, GradeDeIndicadores, Pagina } from "@/components/padrao";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { VisoesDaLista } from "@/components/layout/ListaV1";
import { Paginacao } from "@/components/layout/Paginacao";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { useOrdenacao } from "@/components/layout/SortHeader";
import { LinhaDeOrcamento } from "@/components/orcamentos/LinhaDeOrcamento";
import { ModelosDeOrcamento } from "@/components/orcamentos/ModelosDeOrcamento";
import { PainelDeOrcamento } from "@/components/orcamentos/PainelDeOrcamento";
import { TabelaDeOrcamentos } from "@/components/orcamentos/TabelaDeOrcamentos";
import { useAcoesDeOrcamento } from "@/components/orcamentos/useAcoesDeOrcamento";
import { Button } from "@/components/ui/button";
import { useMembers } from "@/hooks/queries/useMembers";
import { useOrcamentos } from "@/hooks/queries/useOrcamentos";
import { useOrg } from "@/hooks/useOrg";
import { formatarMesAno, formatarMoedaInteira } from "@/lib/formato";
import {
  casaComBusca, contarPorSituacao, ordenarOrcamentos, passaNoFiltro, resumirOrcamentos, FILTROS_DE_ORCAMENTO,
  type FiltroDeOrcamento, type OrdemDeOrcamento, type ValorPorMoeda,
} from "@/lib/orcamento-resumo";

const POR_PAGINA = 50;

/** Uma moeda por parcela: somar moedas diferentes daria um número sem unidade. */
function textoDoValor(v: ValorPorMoeda): string {
  const moedas = Object.keys(v);
  return moedas.length === 0 ? formatarMoedaInteira(0) : moedas.map((m) => formatarMoedaInteira(v[m], m)).join(" + ");
}

export default function Orcamentos() {
  const { orgId } = useOrg();
  const { data: orcamentos = [], isLoading, isError, isFetching, refetch } = useOrcamentos();
  const { data: membros = [] } = useMembers();
  const { sortKey: ordem, sortDir: sentido, toggleSort } = useOrdenacao<OrdemDeOrcamento>("numero");

  /* Situação, busca e orçamento aberto moram na URL: F5, Voltar e link mantêm a visão. */
  const [params, setParams] = useSearchParams();
  const pedida = params.get("situacao") as FiltroDeOrcamento | null;
  const filtro = pedida && FILTROS_DE_ORCAMENTO.includes(pedida) ? pedida : "todos";
  const busca = params.get("q") ?? "";
  const abertoId = params.get("id");
  const mudar = (parte: Record<string, string | null>, replace = true) => setParams((atual) => {
    const proximo = new URLSearchParams(atual);
    for (const [k, v] of Object.entries(parte)) { if (v) proximo.set(k, v); else proximo.delete(k); }
    return proximo;
  }, { replace });
  const abrir = (id: string) => mudar({ id }, false);
  const fechar = () => mudar({ id: null });

  const [modelosAberto, setModelosAberto] = useState(false);
  const acoes = useAcoesDeOrcamento({ aoCriar: abrir, aoExcluir: fechar });

  const resumo = useMemo(() => resumirOrcamentos(orcamentos), [orcamentos]);
  const contagens = useMemo(() => contarPorSituacao(orcamentos), [orcamentos]);
  const visiveis = useMemo(
    () => ordenarOrcamentos(orcamentos.filter((o) => passaNoFiltro(o, filtro) && casaComBusca(o, busca)), ordem, sentido),
    [orcamentos, filtro, busca, ordem, sentido],
  );

  // A página vale para uma combinação de filtro e ordem: mudar qualquer um volta à primeira.
  const recorte = [filtro, busca, ordem, sentido].join("|");
  const [paginacao, setPaginacao] = useState({ recorte, pagina: 0 });
  const totalPaginas = Math.ceil(visiveis.length / POR_PAGINA);
  const pagina = paginacao.recorte === recorte ? Math.min(paginacao.pagina, Math.max(0, totalPaginas - 1)) : 0;
  const naPagina = visiveis.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);

  const aberto = orcamentos.find((o) => o.id === abertoId) ?? null;

  if (!orgId) return <SemOrganizacao />;

  const mes = formatarMesAno(new Date()).split(" ")[0];
  const vazia = !isLoading && !isError && orcamentos.length === 0;

  return (
    // No celular a página rola inteira: com os indicadores parados sobravam duas linhas de lista.
    <Pagina
      preencher
      className="max-md:h-auto max-md:flex-none"
      titulo="Orçamentos"
      acao={
        <>
          <Button variant="outline" onClick={() => setModelosAberto(true)}><FileText aria-hidden="true" />Modelos</Button>
          <Button onClick={() => acoes.novo()}><Plus aria-hidden="true" />Novo orçamento</Button>
        </>
      }
    >
      {abertoId && !aberto && !isFetching && !isError && (
        <BarraDeMensagem tom="atencao" acao={<Button variant="ghost" size="sm" onClick={fechar}>Fechar</Button>}>
          Este orçamento foi excluído ou é de outra organização.
        </BarraDeMensagem>
      )}

      {!vazia && !isError && (
        <div role="group" aria-label="Resumo dos orçamentos" className="shrink-0">
          <GradeDeIndicadores>
            <CartaoDeIndicador rotulo={`Enviados em ${mes}`} valor={resumo.enviadosNoMes.quantidade} subtexto={textoDoValor(resumo.enviadosNoMes.valor)} />
            <CartaoDeIndicador
              rotulo={`Aprovados em ${mes}`} valor={resumo.aprovadoNoMes.quantidade}
              subtexto={`${textoDoValor(resumo.aprovadoNoMes.valor)}${resumo.aceitosSobreEnviados === null ? "" : `, ${Math.round(resumo.aceitosSobreEnviados * 100)}% dos enviados`}`}
            />
            <CartaoDeIndicador rotulo="Aguardando resposta" valor={resumo.emAberto.quantidade} subtexto={textoDoValor(resumo.emAberto.valor)} />
            <CartaoDeIndicador
              rotulo="Vencem até amanhã" valor={resumo.expiramEmBreve.quantidade} subtexto={textoDoValor(resumo.expiramEmBreve.valor)}
              tom={resumo.expiramEmBreve.quantidade > 0 ? "atencao" : undefined}
            />
          </GradeDeIndicadores>
        </div>
      )}

      {!vazia && (
        <>
          <VisoesDaLista<FiltroDeOrcamento>
            rotulo="Situação do orçamento" valor={filtro} onChange={(v) => mudar({ situacao: v === "todos" ? null : v })}
            visoes={[
              { valor: "todos", rotulo: "Todos", contagem: contagens.todos },
              { valor: "rascunho", rotulo: "Rascunhos", contagem: contagens.rascunho },
              { valor: "enviado", rotulo: "Aguardando resposta", contagem: contagens.enviado },
              { valor: "aprovado", rotulo: "Aprovados", contagem: contagens.aprovado },
              { valor: "recusado", rotulo: "Recusados", contagem: contagens.recusado },
              { valor: "expirado", rotulo: "Vencidos", contagem: contagens.expirado },
            ]}
          />
          <BarraDeFerramentas
            busca={{ valor: busca, onChange: (q) => mudar({ q: q || null }), placeholder: "Número, cliente ou item", rotulo: "Buscar orçamentos" }}
            contador={isLoading ? undefined : visiveis.length}
          />
        </>
      )}

      <div className="flex min-h-0 flex-1 flex-col max-md:flex-none">
        {isLoading ? <LoadingState linhas={8} />
          : isError ? <ErrorState descricao="A lista de orçamentos não pôde ser carregada." onTentarNovamente={() => void refetch()} />
            : vazia ? (
              <EmptyState
                icone={Receipt} titulo="Nenhum orçamento ainda" descricao="Monte um com os produtos do catálogo e envie o link para o cliente aprovar."
                acao={<Button onClick={() => acoes.novo()}><Plus aria-hidden="true" />Novo orçamento</Button>}
              />
            ) : visiveis.length === 0 ? (
              <EmptyState
                icone={busca ? Search : Receipt} titulo={busca ? "Nenhum orçamento encontrado" : "Nenhum orçamento nesta situação"}
                acao={<Button variant="outline" onClick={() => mudar({ q: null, situacao: null })}>Ver todos</Button>}
              />
            ) : (
              <>
                <div className="hidden min-h-0 flex-col md:flex">
                  <TabelaDeOrcamentos
                    orcamentos={naPagina} abertoId={abertoId} membros={membros} ordem={ordem} sentido={sentido}
                    onOrdenar={toggleSort} aoAbrir={(o) => abrir(o.id)} acoesDe={acoes.menuDe}
                  />
                </div>
                <ul className="-mx-4 divide-y divide-border border-y border-border md:hidden">
                  {naPagina.map((o) => <LinhaDeOrcamento key={o.id} orcamento={o} aoAbrir={(x) => abrir(x.id)} />)}
                </ul>
              </>
            )}
      </div>

      <div className="shrink-0">
        <Paginacao pagina={pagina} totalPaginas={totalPaginas} total={visiveis.length} unidade="orçamento" onMudar={(p) => setPaginacao({ recorte, pagina: p })} />
      </div>

      <ModelosDeOrcamento aberto={modelosAberto} aoFechar={() => setModelosAberto(false)} aoUsar={(m) => acoes.novo(m)} />
      <PainelDeOrcamento orcamento={aberto} acoes={acoes} aoFechar={fechar} />
      {acoes.dialogos}
    </Pagina>
  );
}
