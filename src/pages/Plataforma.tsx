import { useMemo } from "react";
import { vizinhasDe } from "@/components/crm/vizinhas";
import { Building2 } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { Paginacao } from "@/components/layout/Paginacao";
import { SortHeader } from "@/components/layout/SortHeader";
import { BarraDeFerramentas, CartaoDeIndicador, GradeDeIndicadores, Pagina } from "@/components/padrao";
import { FichaDaEmpresaCliente } from "@/components/plataforma/FichaDaEmpresaCliente";
import { MedicaoDosAnuncios } from "@/components/plataforma/MedicaoDosAnuncios";
import { SituacaoDaEmpresa } from "@/components/plataforma/SituacaoDaEmpresa";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useEmpresasClientes, useTamanhoDoBanco } from "@/hooks/queries/usePlataforma";
import { paginaDaUrl, paginaParaUrl, useBuscaNaUrl, useFichaNaUrl, useOrdenacaoNaUrl, useParametrosDaUrl } from "@/hooks/useParametrosDaUrl";
import { DIAS_PARADA, nomeDaEmpresa, situacaoDe, type EmpresaCliente, type Situacao } from "@/lib/api/plataforma";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarNumero, formatarTamanho, formatarTempoRelativo, normalizarBusca, pluralizar } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";
import { cn } from "@/lib/utils";

const COLUNAS = ["nome", "origem", "pessoas", "contatos", "mensagens", "ia", "ultimo_acesso", "criada_em"] as const;
type Coluna = (typeof COLUNAS)[number];
const VISOES: Record<string, Situacao> = { ativas: "ativa", paradas: "parada", bloqueadas: "bloqueada" };
const POR_PAGINA = 50;

const valorDe = (e: EmpresaCliente, c: Coluna): string | number =>
  c === "nome" ? normalizarBusca(nomeDaEmpresa(e)) : c === "origem" ? nomeDaOrigem(e.origem) + (e.origem?.utm_campaign ?? "") : c === "ia" ? e.usou_sugestoes + e.usou_agente : e[c] ?? "";

/** O que o dono da plataforma vê: cada empresa cliente em números, e o que ela pode usar. */
export default function Plataforma() {
  const { data: empresas = [], isPending, isError, error, refetch } = useEmpresasClientes();
  const { data: banco } = useTamanhoDoBanco();
  const url = useParametrosDaUrl();
  const { params, mudar } = url;
  const busca = useBuscaNaUrl(params.get("q") ?? "", (q) => mudar({ q, pagina: null }));
  const { sortKey, sortDir, toggleSort } = useOrdenacaoNaUrl<Coluna>(url, COLUNAS, "criada_em");
  const ficha = useFichaNaUrl();
  const visao = params.get("ver") ?? "";
  const ver = (v: string) => mudar({ ver: v && v !== visao ? v : null, pagina: null });

  const conta = useMemo(() => {
    const agora = new Date();
    const n = { ativa: 0, parada: 0, bloqueada: 0, novas: 0 };
    for (const e of empresas) {
      n[situacaoDe(e)]++;
      const c = new Date(e.criada_em);
      if (c.getMonth() === agora.getMonth() && c.getFullYear() === agora.getFullYear()) n.novas++;
    }
    return n;
  }, [empresas]);

  const lista = useMemo(() => {
    const termo = normalizarBusca(busca.texto.trim());
    return empresas
      .filter((e) => (!VISOES[visao] || situacaoDe(e) === VISOES[visao]) && (!termo || normalizarBusca(`${nomeDaEmpresa(e)} ${e.nome} ${e.dono_nome ?? ""} ${e.dono_email ?? ""} ${nomeDaOrigem(e.origem)} ${e.origem?.utm_campaign ?? ""}`).includes(termo)))
      .sort((a, b) => {
        const x = valorDe(a, sortKey), y = valorDe(b, sortKey);
        const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
        return sortDir === "asc" ? r : -r;
      });
  }, [empresas, visao, busca.texto, sortKey, sortDir]);

  const totalDePaginas = Math.ceil(lista.length / POR_PAGINA);
  const pagina = Math.min(paginaDaUrl(params.get("pagina")), Math.max(0, totalDePaginas - 1));
  const naTela = lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const cabecalho = (campo: Coluna, rotulo: string) => <SortHeader rotulo={rotulo} campo={campo} sortKey={sortKey} sortDir={sortDir} onToggle={toggleSort} />;
  const limpar = () => { busca.setTexto(""); mudar({ q: null, ver: null, pagina: null }); };

  return (
    <Pagina preencher acao={<MedicaoDosAnuncios />} titulo="Plataforma" subtitulo={banco ? `O banco de dados ocupa ${formatarTamanho(banco)}` : "As empresas que usam o CRM"}>
      <GradeDeIndicadores>
        <CartaoDeIndicador rotulo="Empresas" valor={formatarNumero(empresas.length)} subtexto={conta.novas ? `${conta.novas} ${pluralizar(conta.novas, "nova")} neste mês` : "Nenhuma nova neste mês"} selecionado={!visao} onClick={() => ver("")} />
        <CartaoDeIndicador rotulo="Ativas" valor={formatarNumero(conta.ativa)} subtexto={`Alguém entrou em ${DIAS_PARADA} dias`} selecionado={visao === "ativas"} onClick={() => ver("ativas")} />
        <CartaoDeIndicador rotulo="Paradas" valor={formatarNumero(conta.parada)} subtexto={`Ninguém entra há ${DIAS_PARADA} dias`} selecionado={visao === "paradas"} onClick={() => ver("paradas")} />
        <CartaoDeIndicador rotulo="Bloqueadas" valor={formatarNumero(conta.bloqueada)} subtexto="Sem acesso ao CRM" selecionado={visao === "bloqueadas"} onClick={() => ver("bloqueadas")} />
      </GradeDeIndicadores>

      <BarraDeFerramentas busca={{ valor: busca.texto, onChange: busca.setTexto, placeholder: "Empresa, e-mail ou campanha", rotulo: "Buscar empresas clientes" }} contador={lista.length} />

      <div className="flex min-h-0 flex-1 flex-col">
        {isPending ? <LoadingState linhas={8} />
          : isError ? <ErrorState descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
          : lista.length === 0 ? (
            <EmptyState icone={Building2} titulo={empresas.length ? "Nenhuma empresa encontrada" : "Nenhuma empresa ainda"}
              descricao={empresas.length ? "Nada com essa busca e esse filtro." : "Quem criar uma conta aparece aqui."}
              acao={empresas.length ? <Button variant="outline" size="sm" onClick={limpar}>Ver todas</Button> : undefined} />
          ) : (
            <div data-rolagem="tabela" className="vx-table min-h-0 overflow-auto">
              <Table containerClassName="overflow-visible">
                <TableHeader className="sticky top-0 z-10 bg-card">
                  <TableRow>
                    <TableHead>{cabecalho("nome", "Empresa")}</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead className="hidden xl:table-cell">{cabecalho("origem", "Veio de")}</TableHead>
                    <TableHead className="hidden sm:table-cell">{cabecalho("ultimo_acesso", "Último acesso")}</TableHead>
                    <TableHead className="hidden md:table-cell">{cabecalho("pessoas", "Pessoas")}</TableHead>
                    <TableHead className="hidden md:table-cell">{cabecalho("contatos", "Contatos")}</TableHead>
                    <TableHead className="vx-col-folga hidden lg:table-cell">{cabecalho("mensagens", "Mensagens em 30 dias")}</TableHead>
                    <TableHead className="vx-col-folga hidden lg:table-cell">{cabecalho("ia", "Uso da IA no mês")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {naTela.map((e) => (
                    <TableRow key={e.id} aria-current={e.id === ficha.id || undefined} className={cn("cursor-pointer", e.id === ficha.id && "vx-linha-aberta")} onClick={() => ficha.abrir(e.id)}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Iniciais nome={nomeDaEmpresa(e)} forma="empresa" />
                          <div className="min-w-0">
                            <button type="button" className="rounded text-left font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{nomeDaEmpresa(e)}</button>
                            {e.dono_email && <p className="truncate text-xs text-muted-foreground max-sm:max-w-[11rem]">{e.dono_email}</p>}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell><SituacaoDaEmpresa empresa={e} /></TableCell>
                      <TableCell className="hidden max-w-[12rem] xl:table-cell">
                        <p className="truncate">{nomeDaOrigem(e.origem)}</p>
                        {e.origem?.utm_campaign && <p className="truncate text-xs text-muted-foreground">{e.origem.utm_campaign}</p>}
                      </TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground sm:table-cell">{e.ultimo_acesso ? formatarTempoRelativo(e.ultimo_acesso) : "Nunca entrou"}</TableCell>
                      <TableCell className="hidden tabular-nums md:table-cell">{e.pessoas || ""}</TableCell>
                      <TableCell className="hidden tabular-nums md:table-cell">{e.contatos ? formatarNumero(e.contatos) : ""}</TableCell>
                      <TableCell className="vx-col-folga hidden tabular-nums lg:table-cell">{e.mensagens ? formatarNumero(e.mensagens) : ""}</TableCell>
                      <TableCell className="vx-col-folga hidden tabular-nums lg:table-cell">
                        {!e.ia ? <span className="text-muted-foreground">Sem IA</span> : e.usou_sugestoes + e.usou_agente > 0 ? formatarNumero(e.usou_sugestoes + e.usou_agente) : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
      </div>
      <div className="shrink-0">
        <Paginacao pagina={pagina} totalPaginas={totalDePaginas} total={lista.length} unidade="empresa" onMudar={(p) => mudar({ pagina: paginaParaUrl(p) })} />
      </div>

      <FichaDaEmpresaCliente empresa={empresas.find((e) => e.id === ficha.id) ?? null} aoFechar={ficha.fechar}
        vizinhas={vizinhasDe(naTela.map((e) => e.id), ficha.id, ficha.abrir)} />
    </Pagina>
  );
}
