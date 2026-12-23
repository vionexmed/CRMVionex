import { Link, useLocation } from "react-router-dom";
import { Eye, Link2, Loader2, Mail } from "@/components/icones";
import { JanelaDaFicha } from "@/components/crm/JanelaDaFicha";
import { BlocoDeDados } from "@/components/crm/Ficha";
import { AssinaturaFeita } from "@/components/orcamento-publico/Assinatura";
import { BotaoDeWhatsApp } from "@/components/orcamentos/BotaoDeWhatsApp";
import { ConversaDoOrcamento } from "@/components/orcamentos/ConversaDoOrcamento";
import { SeloDeOrcamento } from "@/components/orcamentos/SeloDeOrcamento";
import type { AcoesDeOrcamento } from "@/components/orcamentos/useAcoesDeOrcamento";
import { BarraDeMensagem, MenuDeLinha, SeDesligado } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { SheetTitle } from "@/components/ui/sheet";
import { useDeal, useUpdateDeal } from "@/hooks/queries/useDeals";
import { useMembers } from "@/hooks/queries/useMembers";
import { useEventosDoOrcamento } from "@/hooks/queries/useOrcamentos";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { lerPagamento, REGISTRADO_POR, totalDoItem, type OrcamentoComRelacoes, type RespostaDoCliente } from "@/lib/api/orcamentos";
import { nomeDoContato } from "@/lib/contato-formato";
import { formatarData, formatarDataHora, formatarMoeda, formatarNumero } from "@/lib/formato";
import { totaisDoOrcamento } from "@/lib/orcamento-calculo";
import { cn } from "@/lib/utils";
import { codigoDoOrcamento, diasParaVencer, linkDoOrcamento, resumoDeVisualizacoes, situacaoDe } from "@/lib/orcamento-resumo";

/** O orçamento aberto, na página de Orçamentos e dentro do negócio. */
export function PainelDeOrcamento({ orcamento, acoes, aoFechar, noNegocio = false }: {
  orcamento: OrcamentoComRelacoes | null;
  acoes: AcoesDeOrcamento;
  aoFechar: () => void;
  /** Aberto a partir do negócio, que não precisa se repetir na ficha. */
  noNegocio?: boolean;
}) {
  const o = useEnquantoAberto(!!orcamento, orcamento);
  return (
    <JanelaDaFicha aberta={!!orcamento} registro={orcamento?.id} onFechar={aoFechar} className="sm:max-w-[560px]">
      {o && <Ficha orcamento={o} acoes={acoes} noNegocio={noNegocio} />}
    </JanelaDaFicha>
  );
}

const LINK = "rounded text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Ficha({ orcamento: o, acoes, noNegocio }: { orcamento: OrcamentoComRelacoes; acoes: AcoesDeOrcamento; noNegocio: boolean }) {
  const { pathname, search } = useLocation();
  const { data: membros = [] } = useMembers();
  const { data: negocio } = useDeal(o.deal_id ?? undefined);
  const { data: eventos = [] } = useEventosDoOrcamento(o.id);
  const situacao = situacaoDe(o);
  const itens = (o.itens ?? []).map((i) => ({ ...i, preco_unit: Number(i.preco_unit), quantidade: Number(i.quantidade), desconto: Number(i.desconto) }));
  const { subtotal, desconto, total } = totaisDoOrcamento(itens, Number(o.desconto) || 0);
  const dinheiro = (v: number) => formatarMoeda(v, o.moeda);
  const vezes = Number(o.visualizacoes) || 0;
  const pagou = eventos.find((e) => e.tipo === "pagamento");
  const comprovante = o.status === "aprovado" ? (o.resposta as RespostaDoCliente | null) : null;

  return (
    <>
      <header className="flex items-start gap-3 pr-10">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SheetTitle>{codigoDoOrcamento(o.numero)}</SheetTitle>
            <SeloDeOrcamento orcamento={o} />
          </div>
          {o.titulo && <p className="mt-0.5 break-words text-sm text-muted-foreground">{o.titulo}</p>}
        </div>
        <MenuDeLinha rotulo="Mais ações do orçamento" acoes={acoes.menuDe(o)} />
      </header>

      <p className="text-3xl font-semibold tabular-nums">{dinheiro(total)}</p>

      {acoes.semLink ? <SeDesligado recurso="orcamento" /> : <div className="flex flex-wrap gap-2">
        {!o.decidido_em && (
          <>
            <BotaoDeWhatsApp orcamento={o} variant={situacao === "rascunho" ? "default" : "outline"} texto={(nome, link) => `Oi${nome}! Aqui está o seu orçamento:\n${link}`}>WhatsApp</BotaoDeWhatsApp>
            <Button variant="outline" onClick={() => acoes.enviarPorEmail(o)}><Mail aria-hidden="true" />E-mail</Button>
            <Button variant="outline" onClick={() => void acoes.copiarLink(o)}><Link2 aria-hidden="true" />Copiar link</Button>
          </>
        )}
        <Button variant="outline" asChild><a href={linkDoOrcamento(o.token)} target="_blank" rel="noopener noreferrer"><Eye aria-hidden="true" />Ver como o cliente</a></Button>
      </div>}

      <Andamento orcamento={o} acoes={acoes} />
      {pagou && <BarraDeMensagem className="pr-3">{pagou.nome ?? "O cliente"} avisou que pagou {dinheiro(Math.round(total * (lerPagamento(o.pagamento).entrada ?? 100)) / 100)} em {formatarDataHora(pagou.created_at)}. Confira na sua conta.</BarraDeMensagem>}
      {situacao === "aprovado" && negocio && <ValorDoNegocio negocio={negocio} total={total} moeda={o.moeda} />}

      <div className="mt-2 space-y-6">
        <ConversaDoOrcamento key={o.id} orcamento={o} eventos={eventos} />
        <BlocoDeDados titulo="Dados" itens={[
          ["Cliente", o.contact && <Link to={`/contacts?id=${o.contact.id}`} className={LINK}>{nomeDoContato(o.contact.first_name, o.contact.last_name)}</Link>],
          ["Empresa", o.company && <Link to={`/companies?id=${o.company.id}`} className={LINK}>{o.company.name}</Link>],
          ["Negócio", !noNegocio && negocio && <Link to={`/deals/${negocio.id}`} state={{ voltar: pathname + search }} className={LINK}>{negocio.title}</Link>],
          ["Responsável", membros.find((m) => m.id === o.owner_id)?.name],
          ["Válido até", o.valido_ate ? formatarData(o.valido_ate) : "Sem prazo"],
        ]} />

        <section>
          <h3 className="vx-titulo-secao">Itens</h3>
          <ul className="mt-2 divide-y divide-border border-b border-border text-sm">
            {itens.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p className={cn("break-words", !i.escolhido && "text-muted-foreground")}>{i.nome}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {formatarNumero(i.quantidade)} {i.unidade} × {dinheiro(i.preco_unit)}{i.desconto > 0 && ` − ${dinheiro(i.desconto)}`}
                  </p>
                  {i.tipo !== "incluido" && <p className="text-xs text-muted-foreground">{i.tipo === "opcional" ? "Opcional" : "Opção de escolha"}{o.decidido_em ? (i.escolhido ? ", escolhido pelo cliente" : ", não escolhido") : i.escolhido ? ", já vem marcado" : ""}</p>}
                </div>
                <span className={cn("shrink-0 tabular-nums", !i.escolhido && "text-muted-foreground")}>{dinheiro(totalDoItem(i))}</span>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 pt-3 text-sm tabular-nums">
            {desconto > 0 && (
              <>
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{dinheiro(subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Desconto</dt><dd>− {dinheiro(desconto)}</dd></div>
              </>
            )}
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{dinheiro(total)}</dd></div>
          </dl>
        </section>

        {comprovante?.codigo && (
          <div>
            <BlocoDeDados titulo="Comprovante" itens={[
              ["Aprovado por", comprovante.nome],
              ["CPF ou CNPJ", comprovante.documento],
              ["Quando", comprovante.em && formatarDataHora(comprovante.em)],
              ["Código", <span key="codigo" className="font-mono">{comprovante.codigo}</span>],
            ]} />
            {comprovante.assinatura && <AssinaturaFeita assinatura={comprovante.assinatura} nome={comprovante.nome ?? ""} className="mt-2" />}
          </div>
        )}
        {o.mensagem && <Texto titulo="Mensagem de abertura">{o.mensagem}</Texto>}
        {o.condicoes && <Texto titulo="Condições">{o.condicoes}</Texto>}
        {o.observacoes && <Texto titulo="Observação interna">{o.observacoes}</Texto>}

        <BlocoDeDados titulo="Histórico" itens={[
          ["Criado", formatarDataHora(o.created_at)],
          ["Enviado", o.enviado_em && formatarDataHora(o.enviado_em)],
          ["Visto pelo cliente", o.visto_em && `${formatarDataHora(o.visto_em)}${vezes > 1 ? `, ${vezes} vezes` : ""}`],
          [o.status === "recusado" ? "Recusado" : "Aprovado", o.decidido_em && formatarDataHora(o.decidido_em)],
        ]} />
      </div>
    </>
  );
}

function Texto({ titulo, children }: { titulo: string; children: string }) {
  return (
    <section>
      <h3 className="vx-titulo-secao">{titulo}</h3>
      <p className="mt-2 whitespace-pre-line break-words text-sm">{children}</p>
    </section>
  );
}

/** Em que pé está e o próximo passo: uma frase e, quando há o que fazer, um botão. */
function Andamento({ orcamento: o, acoes }: { orcamento: OrcamentoComRelacoes; acoes: AcoesDeOrcamento }) {
  const situacao = situacaoDe(o);
  const botao = (rotulo: string, onClick: () => void) => <Button variant="outline" size="sm" onClick={onClick}>{rotulo}</Button>;
  if (situacao === "rascunho") {
    if ((diasParaVencer(o.valido_ate) ?? 0) < 0) {
      return <BarraDeMensagem tom="atencao" acao={botao("Alterar validade", () => acoes.editar(o))}>A validade já passou.</BarraDeMensagem>;
    }
    return <BarraDeMensagem acao={botao("Marcar como enviado", () => void acoes.marcarEnviado(o))}>Já mandou o link ao cliente?</BarraDeMensagem>;
  }
  if (situacao === "enviado") {
    return (
      <BarraDeMensagem acao={botao("Registrar resposta", () => acoes.registrarResposta(o))}>
        {resumoDeVisualizacoes(o) ?? "O cliente ainda não abriu o link."}
      </BarraDeMensagem>
    );
  }
  if (situacao === "expirado") {
    return (
      <BarraDeMensagem tom="atencao" acao={botao("Alterar validade", () => acoes.editar(o))}>
        Venceu em {formatarData(o.valido_ate)}. O cliente não consegue mais aprovar.
      </BarraDeMensagem>
    );
  }
  return (
    <BarraDeMensagem tom={situacao === "aprovado" ? "sucesso" : "perigo"} className="pr-3">
      {o.decidido_por ? `${situacao === "aprovado" ? "Aprovado" : "Recusado"}. ${quem(o.decidido_por)}` : situacao === "aprovado" ? "Aprovado." : "Recusado."}
      {o.motivo_recusa && <span className="mt-0.5 block text-muted-foreground">{o.motivo_recusa}</span>}
    </BarraDeMensagem>
  );
}

/** "Registrado por Ana." ou "Resposta de Paula Ramos.", quando foi o próprio cliente. */
const quem = (por: string) => (por.startsWith(REGISTRADO_POR) ? `${por}.` : `Resposta de ${por}.`);

/** SUGERE, não grava sozinho: o valor do negócio pode ter sido ajustado à mão por alguém. */
function ValorDoNegocio({ negocio, total, moeda }: { negocio: { id: string; value: number | string | null; currency: string | null }; total: number; moeda: string }) {
  const agir = useAcao();
  const { mutateAsync: atualizar, isPending } = useUpdateDeal();
  const atual = Number(negocio.value) || 0;
  if (Math.abs(atual - total) <= 0.01 || (negocio.currency ?? "BRL") !== moeda) return null;
  return (
    <BarraDeMensagem acao={
      <Button variant="outline" size="sm" disabled={isPending} onClick={() => void agir(
        () => atualizar({ id: negocio.id, deal: { value: total } }),
        { ok: "Valor do negócio atualizado", erro: "Não deu para atualizar o negócio" },
      )}>
        {isPending && <Loader2 aria-hidden="true" className="animate-spin" />}Usar {formatarMoeda(total, moeda)}
      </Button>
    }>
      O negócio está em {formatarMoeda(atual, moeda)}.
    </BarraDeMensagem>
  );
}
