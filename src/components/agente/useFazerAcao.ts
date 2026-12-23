import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { colocarNoAtendimento } from "@/components/atendimento/rascunho-de-fora";
import { avisar } from "@/components/padrao/avisar";
import { useAuth } from "@/contexts/AuthContext";
import { invalidarAtividadeENegocios } from "@/hooks/queries/useActivities";
import { useUpdateDealStage } from "@/hooks/queries/useDeals";
import { useCriarOrcamento } from "@/hooks/queries/useOrcamentos";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { agenteApi, type Acao, type EstadoDaAcao, type MensagemDoAgente } from "@/lib/api/agente";
import { chaveDaConversa } from "./useConversas";

/**
 * O clique no cartão. Quem grava é a tela, com a sessão da pessoa: vale para o agente tudo o que o banco
 * já permite ou nega a ela. Primeiro toma o cartão (`decidir`), para dois cliques não fazerem duas vezes;
 * se a gravação falhar, devolve.
 */
export function useFazerAcao(conversa: string) {
  const agir = useAcao();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { user } = useAuth();
  const { orgId } = useOrg();
  const { mutateAsync: mudarEtapa } = useUpdateDealStage();
  const { mutateAsync: criarOrcamento } = useCriarOrcamento();

  const marcar = (id: string, estado: EstadoDaAcao) => cache.setQueryData<MensagemDoAgente[]>(chaveDaConversa(conversa),
    (lista) => lista?.map((m) => (m.id === id ? { ...m, acao_estado: estado } : m)));

  const executar = async (acao: Acao): Promise<{ ok: string; desfazer?: () => Promise<unknown>; depois?: () => void }> => {
    if (acao.tipo === "tarefas") {
      const ids = await agenteApi.criarTarefas(acao.dados.map((t) => ({
        org_id: orgId!, user_id: t.responsavel, type: t.tipo, title: t.titulo, body: t.observacao, due_date: t.prazo && new Date(t.prazo).toISOString(),
        contact_id: t.contato, company_id: t.empresa, deal_id: t.negocio,
      })));
      invalidarAtividadeENegocios(cache, orgId);
      return {
        ok: ids.length === 1 ? "Tarefa criada" : `${ids.length} tarefas criadas`,
        desfazer: async () => { await agenteApi.apagarTarefas(ids); invalidarAtividadeENegocios(cache, orgId); },
      };
    }
    if (acao.tipo === "etapas") {
      const antes = await agenteApi.etapasDosNegocios(acao.dados.map((d) => d.negocio));
      for (const d of acao.dados) await mudarEtapa({ id: d.negocio, stageId: d.etapa });
      return {
        ok: acao.dados.length === 1 ? "Etapa alterada" : `${acao.dados.length} negócios mudaram de etapa`,
        desfazer: async () => { for (const n of antes) if (n.stage_id) await mudarEtapa({ id: n.id, stageId: n.stage_id }); },
      };
    }
    if (acao.tipo === "mensagem") {
      const { contato, canal, texto } = acao.dados, thread = `${canal}:${contato}`;
      return {
        ok: "Mensagem no campo", depois: () => {
          colocarNoAtendimento(user?.id, { conversa: thread, texto });
          navigate(`/atendimento?thread=${encodeURIComponent(thread)}`);
        },
      };
    }
    const { titulo, contato, empresa, negocio, validade, moeda, itens } = acao.dados;
    const criado = await criarOrcamento({ dados: { titulo, contact_id: contato, company_id: empresa, deal_id: negocio, valido_ate: validade, moeda, status: "rascunho" }, itens });
    return { ok: `Orçamento nº ${criado.numero} criado`, depois: () => navigate(`/orcamentos?id=${criado.id}`) };
  };

  const fazer = async (id: string, acao: Acao) => {
    let feito: Awaited<ReturnType<typeof executar>> | null = null;
    await agir(async () => {
      if (!(await agenteApi.decidir(id, "feita"))) {
        void cache.invalidateQueries({ queryKey: chaveDaConversa(conversa) });
        throw { message: "Este pedido já foi respondido." };
      }
      try {
        feito = await executar(acao);
      } catch (e) {
        await agenteApi.decidir(id, "aguardando").catch(() => {});
        throw e;
      }
      marcar(id, "feita");
    }, { erro: "Não foi possível fazer isto" });
    if (!feito) return;
    const { ok, desfazer, depois } = feito as Awaited<ReturnType<typeof executar>>;
    if (depois) depois();
    if (acao.tipo === "mensagem") avisar({ titulo: ok, detalhe: "Revise e envie" });
    else void agir(async () => {}, {
      ok, erro: "", desfazer: desfazer && (async () => {
        await desfazer();
        // O cartão deixa de dizer que foi feito. Desfazer é cancelar: não volta a oferecer o botão.
        if (await agenteApi.decidir(id, "aguardando") && await agenteApi.decidir(id, "cancelada")) marcar(id, "cancelada");
      }),
    });
  };

  const cancelar = (id: string) => agir(async () => {
    if (await agenteApi.decidir(id, "cancelada")) marcar(id, "cancelada");
    else void cache.invalidateQueries({ queryKey: chaveDaConversa(conversa) });
  }, { erro: "Não foi possível cancelar" });

  return { fazer, cancelar };
}
