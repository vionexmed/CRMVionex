import { useMemo } from "react";
import { vizinhasDe } from "@/components/crm/vizinhas";
import { Building2, LayoutGrid, List } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Paginacao } from "@/components/layout/Paginacao";
import { BarraDeFerramentas, CartaoDeIndicador, GradeDeIndicadores, MenuExibir, Pagina } from "@/components/padrao";
import { AcessosDaPlataforma } from "@/components/plataforma/AcessosDaPlataforma";
import { CartaoDaCliente } from "@/components/plataforma/CartaoDaCliente";
import { contar, motivoDeContato, semCadastro } from "@/components/plataforma/clientes";
import { FichaDaEmpresaCliente } from "@/components/plataforma/FichaDaEmpresaCliente";
import { MedicaoDosAnuncios } from "@/components/plataforma/MedicaoDosAnuncios";
import { TabelaDeClientes, type Coluna } from "@/components/plataforma/TabelaDeClientes";
import { VisaoGeral } from "@/components/plataforma/VisaoGeral";
import { Button } from "@/components/ui/button";
import { useEmpresasClientes, useTamanhoDoBanco } from "@/hooks/queries/usePlataforma";
import { paginaDaUrl, paginaParaUrl, useBuscaNaUrl, useFichaNaUrl, useOrdenacaoNaUrl, useParametrosDaUrl } from "@/hooks/useParametrosDaUrl";
import { DIAS_PARADA, nomeDaEmpresa, situacaoDe, type EmpresaCliente } from "@/lib/api/plataforma";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarNumero, formatarTamanho, normalizarBusca, pluralizar } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";

const COLUNAS = ["nome", "origem", "contatos", "mensagens", "ia", "ultimo_acesso", "criada_em"] as const satisfies readonly Coluna[];
const ORDENS: [Coluna, string][] = [["criada_em", "Entrada"], ["nome", "Nome"], ["ultimo_acesso", "Último acesso"], ["contatos", "Contatos"], ["mensagens", "Mensagens"], ["ia", "Uso da IA"]];
const VISOES: Record<string, (e: EmpresaCliente) => boolean> = {
  ativas: (e) => situacaoDe(e) === "ativa", paradas: (e) => situacaoDe(e) === "parada", bloqueadas: (e) => e.bloqueada, "sem-cadastro": semCadastro, chamar: (e) => !!motivoDeContato(e),
};
const POR_PAGINA = 48;

const valorDe = (e: EmpresaCliente, c: Coluna): string | number =>
  c === "nome" ? normalizarBusca(nomeDaEmpresa(e)) : c === "origem" ? nomeDaOrigem(e.origem) + (e.origem?.utm_campaign ?? "") : c === "ia" ? e.usou_sugestoes + e.usou_agente : e[c] ?? "";
const ondeProcurar = (e: EmpresaCliente) =>
  normalizarBusca([nomeDaEmpresa(e), e.nome, e.dono_nome, e.dono_email, nomeDaOrigem(e.origem), e.origem?.utm_campaign, e.cadastro?.perfil.ramo, e.cadastro?.perfil.whatsapp, e.cadastro?.documento.razao_social, e.cadastro?.documento.cnpj].join(" "));

/** O que o dono da plataforma vê: se ela cresce, quem são as empresas, a ficha de cada uma e o que ela pode usar. */
export default function Plataforma() {
  const { data: empresas = [], isPending, isError, error, refetch } = useEmpresasClientes();
  const { data: banco } = useTamanhoDoBanco();
  const url = useParametrosDaUrl();
  const { params, mudar } = url;
  const busca = useBuscaNaUrl(params.get("q") ?? "", (q) => mudar({ q, pagina: null }));
  const { sortKey, sortDir, toggleSort, setSortDir } = useOrdenacaoNaUrl<Coluna>(url, COLUNAS, "criada_em");
  const ficha = useFichaNaUrl();
  const visao = params.get("ver") ?? "", emLista = params.get("modo") === "lista";
  const ver = (v: string) => mudar({ ver: v && v !== visao ? v : null, pagina: null });
  const conta = useMemo(() => contar(empresas), [empresas]);

  const lista = useMemo(() => {
    const termo = normalizarBusca(busca.texto.trim()), daVisao = VISOES[visao];
    return empresas
      .filter((e) => (!daVisao || daVisao(e)) && (!termo || ondeProcurar(e).includes(termo)))
      .sort((a, b) => {
        const x = valorDe(a, sortKey), y = valorDe(b, sortKey);
        const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return sortDir === "asc" ? r : -r;
      });
  }, [empresas, visao, busca.texto, sortKey, sortDir]);

  const totalDePaginas = Math.ceil(lista.length / POR_PAGINA);
  const pagina = Math.min(paginaDaUrl(params.get("pagina")), Math.max(0, totalDePaginas - 1));
  const naTela = lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const limpar = () => { busca.setTexto(""); mudar({ q: null, ver: null, pagina: null }); };
  const indicador = (v: string, rotulo: string, valor: number, subtexto: string) => (
    <CartaoDeIndicador rotulo={rotulo} valor={formatarNumero(valor)} subtexto={subtexto} selecionado={visao === v} onClick={() => ver(v)} />
  );

  return (
    <Pagina acao={<div className="flex items-center gap-2"><AcessosDaPlataforma /><MedicaoDosAnuncios /></div>} titulo="Painel" subtitulo={banco ? `O banco de dados ocupa ${formatarTamanho(banco)}` : "As empresas que usam o CRM"}>
      {isPending ? <LoadingState linhas={8} />
        : isError ? <ErrorState descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
        : empresas.length === 0 ? <EmptyState icone={Building2} titulo="Nenhuma empresa ainda" descricao="Quem criar uma conta aparece aqui." />
        : (
          <>
            <GradeDeIndicadores>
              {indicador("", "Empresas", empresas.length, conta.novas ? `${conta.novas} ${pluralizar(conta.novas, "nova")} neste mês` : "Nenhuma nova neste mês")}
              {indicador("ativas", "Ativas", conta.ativa, `Alguém entrou em ${DIAS_PARADA} dias`)}
              {indicador("paradas", "Paradas", conta.parada, `Ninguém entra há ${DIAS_PARADA} dias`)}
              {indicador("bloqueadas", "Bloqueadas", conta.bloqueada, "Sem acesso ao CRM")}
              {empresas.some((e) => e.cadastro) && indicador("sem-cadastro", "Sem cadastro", conta.semCadastro, "Ainda não responderam")}
            </GradeDeIndicadores>

            <VisaoGeral empresas={empresas} aoAbrir={ficha.abrir} verTodas={() => mudar({ ver: "chamar", pagina: null })} />

            <BarraDeFerramentas className="mt-2" busca={{ valor: busca.texto, onChange: busca.setTexto, placeholder: "Empresa, ramo ou e-mail", rotulo: "Buscar empresas clientes" }} contador={lista.length}>
              <MenuExibir<"cartoes" | "lista", Coluna>
                visualizacao={{
                  valor: emLista ? "lista" : "cartoes", onChange: (v) => mudar({ modo: v === "lista" ? v : null }),
                  opcoes: [{ valor: "cartoes", rotulo: "Cartões", icone: <LayoutGrid aria-hidden="true" /> }, { valor: "lista", rotulo: "Lista", icone: <List aria-hidden="true" /> }],
                }}
                ordenacao={{ valor: sortKey, opcoes: ORDENS, onChange: (c) => { if (c !== sortKey) toggleSort(c); }, direcao: { valor: sortDir, onChange: setSortDir } }}
              />
            </BarraDeFerramentas>

            {lista.length === 0
              ? <EmptyState icone={Building2} titulo="Nenhuma empresa encontrada" descricao="Nada com essa busca e esse filtro." acao={<Button variant="outline" size="sm" onClick={limpar}>Ver todas</Button>} />
              : emLista ? <TabelaDeClientes empresas={naTela} aberta={ficha.id} aoAbrir={ficha.abrir} sortKey={sortKey} sortDir={sortDir} onOrdenar={toggleSort} />
              : <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-4">{naTela.map((e) => <CartaoDaCliente key={e.id} empresa={e} aberta={e.id === ficha.id} aoAbrir={() => ficha.abrir(e.id)} />)}</div>}
            <Paginacao pagina={pagina} totalPaginas={totalDePaginas} total={lista.length} unidade="empresa" onMudar={(p) => mudar({ pagina: paginaParaUrl(p) })} />
          </>
        )}

      <FichaDaEmpresaCliente empresa={empresas.find((e) => e.id === ficha.id) ?? null} aoFechar={ficha.fechar}
        vizinhas={vizinhasDe(naTela.map((e) => e.id), ficha.id, ficha.abrir)} />
    </Pagina>
  );
}
