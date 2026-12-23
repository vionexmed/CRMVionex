import { useEffect, useState } from "react";
import { BookmarkPlus, Check, Copy, Eye, FileText, Link2, Loader2, Mail, Pencil, RotateCcw, Trash2 } from "@/components/icones";
import { EmailComposeModal } from "@/components/crm/EmailComposeModal";
import { ConstrutorDeOrcamento, type BaseDeOrcamento } from "@/components/orcamentos/ConstrutorDeOrcamento";
import { DocumentoDeOrcamento } from "@/components/orcamentos/DocumentoDeOrcamento";
import { FormularioDeModelo, type ModeloInicial } from "@/components/orcamentos/ModelosDeOrcamento";
import { Campo, ConfirmarExclusao, EscolhaEmCartoes, type AcaoDeLinha } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useMarca } from "@/hooks/useMarca";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { useEmpresaDoDocumento } from "@/hooks/queries/useEmpresaDoDocumento";
import { useMembers } from "@/hooks/queries/useMembers";
import {
  useAtualizarOrcamento, useDesfazerResposta, useExcluirOrcamento, useRegistrarResposta,
} from "@/hooks/queries/useOrcamentos";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useToast } from "@/hooks/use-toast";
import { REGISTRADO_POR, totalDoItem, type OrcamentoComRelacoes } from "@/lib/api/orcamentos";
import { nomeDoContato } from "@/lib/contato-formato";
import { totaisDoOrcamento, type TipoDeItem } from "@/lib/orcamento-calculo";
import { diasDeValidade } from "@/lib/orcamento-modelos";
import { clienteDoOrcamento, codigoDoOrcamento, linkDoOrcamento, situacaoDe } from "@/lib/orcamento-resumo";

const conteudoDe = (o: OrcamentoComRelacoes) => ({
  titulo: o.titulo,
  itens: (o.itens ?? []).map((i) => ({
    produto_id: i.produto_id, nome: i.nome, descricao: i.descricao, unidade: i.unidade,
    preco_unit: Number(i.preco_unit), quantidade: Number(i.quantidade), desconto: Number(i.desconto),
    tipo: i.tipo as TipoDeItem, escolhido: i.escolhido,
  })),
  validade_dias: diasDeValidade(o.valido_ate),
  desconto: Number(o.desconto) || 0,
  condicoes: o.condicoes ?? null,
  observacoes: o.observacoes,
  mensagem: o.mensagem, pedir_assinatura: o.pedir_assinatura, pagamento: o.pagamento,
});

/**
 * Tudo o que se faz com um orçamento, para a página e para a seção do negócio: as ações e os
 * diálogos delas. Quem usa só desenha a lista, a gaveta e `dialogos`.
 */
export function useAcoesDeOrcamento({ dealId, contactId, aoCriar, aoExcluir }: {
  dealId?: string;
  contactId?: string | null;
  aoCriar: (id: string) => void;
  aoExcluir: (id: string) => void;
}) {
  const { toast } = useToast();
  const agir = useAcao();
  const { user } = useAuth();
  const { data: membros = [] } = useMembers();
  const semLink = useRecursoDesligado("orcamento");
  const { mutateAsync: atualizar } = useAtualizarOrcamento();
  const { mutateAsync: registrar } = useRegistrarResposta();
  const { mutateAsync: desfazer } = useDesfazerResposta();
  const { mutateAsync: excluir } = useExcluirOrcamento();

  const [construtor, setConstrutor] = useState<{ orcamento?: OrcamentoComRelacoes; base?: BaseDeOrcamento } | null>(null);
  const [respondendo, setRespondendo] = useState<OrcamentoComRelacoes | null>(null);
  const [documento, setDocumento] = useState<OrcamentoComRelacoes | null>(null);
  const [excluindo, setExcluindo] = useState<OrcamentoComRelacoes | null>(null);
  const [modelo, setModelo] = useState<ModeloInicial | null>(null);
  const [email, setEmail] = useState<OrcamentoComRelacoes | null>(null);
  const noEmail = useEnquantoAberto(!!email, email);

  const novo = (base?: BaseDeOrcamento) => setConstrutor({ base });
  const editar = (orcamento: OrcamentoComRelacoes) => setConstrutor({ orcamento });

  /**
   * NÃO grava atividade: quem envia pelo compositor já a registra, e uma segunda linha
   * contaria o mesmo ato duas vezes nas abordagens do painel.
   */
  const marcarEnviado = (o: OrcamentoComRelacoes): Promise<boolean> => agir(
    () => atualizar({ id: o.id, patch: { status: "enviado", enviado_em: new Date().toISOString() } }),
    { ok: `${codigoDoOrcamento(o.numero)} marcado como enviado`, erro: "Não deu para marcar como enviado" },
  );

  const copiarLink = async (o: OrcamentoComRelacoes) => {
    const link = linkDoOrcamento(o.token);
    try {
      await navigator.clipboard.writeText(link);
      toast({ title: "Link copiado" });
    } catch {
      toast({ title: "Não deu para copiar", description: link, variant: "destructive" });
    }
  };

  const menuDe = (o: OrcamentoComRelacoes): AcaoDeLinha[] => [
    // Editar só antes da resposta: mudar item de orçamento aprovado faria o CRM discordar do
    // que o cliente aprovou. Para renegociar, duplica-se.
    ...(o.decidido_em ? [] : [{ rotulo: "Editar", icone: <Pencil aria-hidden="true" />, onSelect: () => editar(o) }]),
    { rotulo: "Duplicar", icone: <Copy aria-hidden="true" />, onSelect: () => novo({ ...conteudoDe(o), moeda: o.moeda, contact_id: o.contact_id, deal_id: o.deal_id }) },
    ...(semLink ? [] : [
    { rotulo: "Copiar link", icone: <Link2 aria-hidden="true" />, onSelect: (): void => void copiarLink(o) },
    { rotulo: "Ver como o cliente", icone: <Eye aria-hidden="true" />, onSelect: (): void => { window.open(linkDoOrcamento(o.token), "_blank", "noopener"); } },
    ]),
    { rotulo: "Ver documento", icone: <FileText aria-hidden="true" />, onSelect: () => setDocumento(o) },
    ...(o.contact?.email && !semLink ? [{ rotulo: "Enviar por e-mail", icone: <Mail aria-hidden="true" />, onSelect: () => setEmail(o) }] : []),
    ...(o.decidido_em
      ? o.decidido_por?.startsWith(REGISTRADO_POR)
        ? [{
            rotulo: "Desfazer resposta", icone: <RotateCcw aria-hidden="true" />,
            onSelect: (): void => void agir(() => desfazer(o), { ok: "Resposta desfeita", erro: "Não deu para desfazer a resposta" }),
          }]
        : []
      : [{ rotulo: "Registrar resposta", icone: <Check aria-hidden="true" />, onSelect: () => setRespondendo(o) }]),
    // A tabela de modelos não guarda moeda: salvar um em dólar faria o próximo nascer em real.
    ...(o.moeda === "BRL" ? [{ rotulo: "Salvar como modelo", icone: <BookmarkPlus aria-hidden="true" />, onSelect: () => setModelo({ nome: "", ...conteudoDe(o) }) }] : []),
    { rotulo: "Excluir", icone: <Trash2 aria-hidden="true" />, onSelect: () => setExcluindo(o), destrutiva: true },
  ];

  const dialogos = (
    <>
      <ConstrutorDeOrcamento
        aberto={!!construtor} orcamento={construtor?.orcamento} base={construtor?.base}
        dealId={dealId} contactIdInicial={contactId} aoCriar={aoCriar} aoFechar={() => setConstrutor(null)}
      />
      <FormularioDeModelo inicial={modelo} aoFechar={() => setModelo(null)} />
      <RegistrarResposta
        orcamento={respondendo} aoFechar={() => setRespondendo(null)}
        aoRegistrar={(o, decisao, motivo) => agir(
          () => registrar({
            orcamento: o, decisao, motivo,
            quem: membros.find((m) => m.id === user?.id)?.name || "a equipe", userId: user?.id ?? null,
          }),
          { ok: decisao === "aprovado" ? "Aprovação registrada" : "Recusa registrada", erro: "Não deu para registrar a resposta" },
        )}
      />
      <VerDocumento orcamento={documento} aoFechar={() => setDocumento(null)} nomeDoResponsavel={(id) => membros.find((m) => m.id === id)?.name ?? null} />
      <ConfirmarExclusao
        aberto={!!excluindo} titulo={`Excluir ${excluindo ? codigoDoOrcamento(excluindo.numero) : ""}?`} onFechar={() => setExcluindo(null)}
        onConfirmar={async () => {
          if (!excluindo) return;
          const id = excluindo.id;
          if (await agir(() => excluir(id), { ok: "Orçamento excluído", erro: "Não deu para excluir o orçamento" })) { setExcluindo(null); aoExcluir(id); }
        }}
      >
        {excluindo && excluindo.status !== "rascunho"
          ? "O link enviado ao cliente deixa de funcionar. Não dá para desfazer."
          : "Não dá para desfazer."}
      </ConfirmarExclusao>
      {/* O compositor já liga o envio ao contato e ao negócio, então ele entra no histórico. */}
      <EmailComposeModal
        open={!!email} onOpenChange={(o) => { if (!o) setEmail(null); }}
        defaultTo={noEmail?.contact?.email ?? ""} defaultContactId={noEmail?.contact_id ?? undefined} defaultDealId={noEmail?.deal_id ?? undefined}
        defaultSubject={noEmail ? `Orçamento ${noEmail.titulo || codigoDoOrcamento(noEmail.numero)}` : ""}
        defaultBody={noEmail ? `Olá, {{primeiro_nome}}.\n\nSegue o orçamento que preparamos para você:\n${linkDoOrcamento(noEmail.token)}\n\nQualquer dúvida, é só responder este e-mail.\n\n{{dono_nome}}` : ""}
        onSent={() => { setEmail(null); if (noEmail?.status === "rascunho") void marcarEnviado(noEmail); }}
      />
    </>
  );

  return { semLink, novo, editar, marcarEnviado, copiarLink, enviarPorEmail: setEmail, registrarResposta: setRespondendo, verDocumento: setDocumento, menuDe, dialogos };
}

export type AcoesDeOrcamento = ReturnType<typeof useAcoesDeOrcamento>;

const RESPOSTAS = [{ valor: "aprovado", rotulo: "Aprovou" }, { valor: "recusado", rotulo: "Recusou" }] as const;

/** A resposta que chegou fora do link: por telefone, WhatsApp ou pessoalmente. */
function RegistrarResposta({ orcamento, aoFechar, aoRegistrar }: {
  orcamento: OrcamentoComRelacoes | null;
  aoFechar: () => void;
  aoRegistrar: (o: OrcamentoComRelacoes, decisao: "aprovado" | "recusado", motivo: string | null) => Promise<boolean>;
}) {
  const [decisao, setDecisao] = useState<"aprovado" | "recusado">("aprovado");
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const visto = useEnquantoAberto(!!orcamento, orcamento);
  const id = orcamento?.id;
  useEffect(() => { if (id) { setDecisao("aprovado"); setMotivo(""); } }, [id]);

  const confirmar = async () => {
    if (!orcamento) return;
    setSalvando(true);
    const ok = await aoRegistrar(orcamento, decisao, decisao === "recusado" ? motivo.trim() || null : null);
    setSalvando(false);
    if (ok) aoFechar();
  };

  return (
    <Dialog open={!!orcamento} onOpenChange={(o) => !o && !salvando && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Resposta de {visto && codigoDoOrcamento(visto.numero)}</DialogTitle>
          <DialogDescription>Para quando o cliente respondeu fora do link. Depois disso o orçamento não pode mais ser editado.</DialogDescription>
        </DialogHeader>
        <EscolhaEmCartoes<"aprovado" | "recusado">
          rotulo="Resposta do cliente" valor={decisao} onChange={setDecisao}
          opcoes={RESPOSTAS}
          className="grid grid-cols-2 gap-2 space-y-0"
        />
        {decisao === "recusado" && (
          <Campo rotulo="Motivo (opcional)"><Textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="O que pesou na decisão" /></Campo>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={salvando}>Cancelar</Button>
          <Button onClick={confirmar} disabled={salvando}>{salvando && <Loader2 aria-hidden="true" className="animate-spin" />}Registrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * O documento como o cliente o recebe, com o PDF. Dentro do CRM, e não pelo link público:
 * abrir o link conta como "visto pelo cliente" e grava isso no histórico dele.
 */
function VerDocumento({ orcamento, aoFechar, nomeDoResponsavel }: {
  orcamento: OrcamentoComRelacoes | null;
  aoFechar: () => void;
  nomeDoResponsavel: (id: string | null) => string | null;
}) {
  const o = useEnquantoAberto(!!orcamento, orcamento);
  const { data: empresa } = useEmpresaDoDocumento();
  const { marca } = useMarca();
  // Cargo ("Diretor") mora no mesmo campo que o tratamento, e só este cabe antes do nome.
  const tratamento = o?.contact?.title?.trim() ?? "";
  const pessoa = o?.contact
    ? `${/^(dra?|sra?|prof)\.?$/i.test(tratamento) ? `${tratamento.replace(/\.?$/, ".")} ` : ""}${nomeDoContato(o.contact.first_name, o.contact.last_name)}`
    : null;
  return (
    <Dialog open={!!orcamento} onOpenChange={(x) => !x && aoFechar()}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-[900px]">
        <DialogHeader className="vx-nao-imprime"><DialogTitle>{o && codigoDoOrcamento(o.numero)}</DialogTitle></DialogHeader>
        {o && (
          <DocumentoDeOrcamento dados={{
            numero: o.numero, titulo: o.titulo, situacao: situacaoDe(o), emitidoEm: o.created_at, validoAte: o.valido_ate, moeda: o.moeda,
            emitente: { ...(empresa?.empresa ?? {}), nome: empresa?.nome ?? "" },
            marca,
            destinatario: { cliente: clienteDoOrcamento(o).nome, contato: pessoa, email: o.contact?.email, telefone: o.contact?.phone },
            responsavel: nomeDoResponsavel(o.owner_id),
            itens: conteudoDe(o).itens.filter((i) => i.escolhido !== false).map((i) => ({ ...i, total: totalDoItem(i) })),
            ...totaisDoOrcamento(conteudoDe(o).itens, Number(o.desconto) || 0),
            condicoes: o.condicoes, token: o.token,
          }} />
        )}
      </DialogContent>
    </Dialog>
  );
}
