import { useEnsaiando } from "@/components/esqueletos/ensaiando";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { contactsApi } from "@/lib/api/contacts";
import { useOrg } from "@/hooks/useOrg";
import { mensagemErro } from "@/lib/erro-supabase";
import {
  atendimentoApi,
  type CanalAtendimento,
  type ContatoDoAtendimento,
  type MensagemUnificada,
} from "@/lib/api/atendimento";

/** A leitura da tela de Atendimento. Uma consulta só, porque a tela mostra UMA lista. */
export const atendimentoKeys = {
  tudo: (orgId: string) => ["atendimento", orgId] as const,
  modelos: (orgId: string) => ["atendimento-modelos", orgId] as const,
  canais: (orgId: string) => ["atendimento-canais", orgId] as const,
};

export type DadosDoAtendimento = {
  mensagens: MensagemUnificada[];
  contatos: Record<string, ContatoDoAtendimento>;
};

/** Só a leitura principal: a chave é prefixo dos números da lateral. */
const reler = (qc: QueryClient, orgId: string) => qc.invalidateQueries({ queryKey: atendimentoKeys.tudo(orgId), exact: true });

export function useAtendimento() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: atendimentoKeys.tudo(orgId ?? ""),
    queryFn: async (): Promise<DadosDoAtendimento> => {
      const mensagens = await atendimentoApi.listarMensagens(orgId!);
      const ids = mensagens.map((m) => m.contact_id).filter((id): id is string => !!id);
      const contatos: Record<string, ContatoDoAtendimento> = {};
      for (const c of await atendimentoApi.listarContatos(ids)) contatos[c.id] = c;

      return { mensagens, contatos };
    },
    enabled: !!orgId,
    // Rede de segurança do tempo real: conexão caída não avisa que caiu.
    refetchInterval: 60_000,
  });
}

export function useModelosDoWhatsApp(ativo: boolean) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: atendimentoKeys.modelos(orgId ?? ""),
    queryFn: () => atendimentoApi.listarModelos(orgId!),
    enabled: !!orgId && ativo,
    staleTime: 5 * 60 * 1000,
  });
}

/** WhatsApp e Instagram conectados? Só booleanos, sem tocar na credencial. */
export function useCanaisConectados() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: atendimentoKeys.canais(orgId ?? ""),
    queryFn: () => atendimentoApi.canaisConectados(orgId!),
    enabled: !!orgId,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Converte a linha CRUA de `whatsapp_messages`/`instagram_messages` na forma da
 * view.
 *
 * `postgres_changes` escuta replicação, que é de TABELA -- view não emite
 * evento. Assinar `mensagens_do_atendimento` não daria erro: simplesmente nunca
 * chegaria nada, e o sintoma seria "mensagem nova só aparece se eu recarregar".
 */
function mensagemDaLinha(
  canal: CanalAtendimento,
  linha: Record<string, unknown>,
): MensagemUnificada {
  const entrada = linha.direction === "inbound";
  const de = (canal === "whatsapp" ? linha.from_number : linha.from_igsid) as string | null;
  const para = (canal === "whatsapp" ? linha.to_number : linha.to_igsid) as string | null;
  return {
    id: linha.id as string,
    canal,
    contact_id: (linha.contact_id as string | null) ?? null,
    deal_id: (linha.deal_id as string | null) ?? null,
    direction: entrada ? "inbound" : "outbound",
    identidade: (entrada ? de : para) ?? "",
    texto: (linha.body as string | null) ?? null,
    message_type: (linha.message_type as string | null) ?? "text",
    status: (linha.status as string | null) ?? "",
    created_at: linha.created_at as string,
    // Coluna ausente (banco sem a migração) é "não sei", e não "não lida".
    lido: !entrada || linha.lida_em !== null,
    user_id: (linha.user_id as string | null) ?? null,
    automatica: (linha.automatica as string | null) ?? null,
  };
}

/**
 * Tempo real dos dois canais.
 *
 * A mensagem entra no cache por `setQueryData` em vez de invalidar a consulta:
 * invalidar refaria a leitura paginada a cada mensagem recebida.
 */
export function useAtendimentoAoVivo() {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const ensaiando = useEnsaiando();

  useEffect(() => {
    if (!orgId || ensaiando) return;

    const aplicar = (m: MensagemUnificada) => {
      qc.setQueryData<DadosDoAtendimento>(atendimentoKeys.tudo(orgId), (antes) => {
        if (!antes) return antes;
        const i = antes.mensagens.findIndex((x) => x.id === m.id);
        const mensagens = i === -1
          ? [...antes.mensagens, m]
          : antes.mensagens.map((x, j) => (j === i ? m : x));
        return { ...antes, mensagens };
      });
      // Primeira mensagem de alguém: sem buscar o contato, a lista mostrava o
      // número no lugar do nome até recarregar a página.
      const cache = qc.getQueryData<DadosDoAtendimento>(atendimentoKeys.tudo(orgId));
      if (m.contact_id && cache && !cache.contatos[m.contact_id]) {
        void atendimentoApi.listarContatos([m.contact_id]).then(([c]) => {
          if (!c) return;
          qc.setQueryData<DadosDoAtendimento>(atendimentoKeys.tudo(orgId), (antes) =>
            antes ? { ...antes, contatos: { ...antes.contatos, [c.id]: c } } : antes);
        }).catch(() => { /* o nome chega na próxima leitura */ });
      }
    };

    const assinar = (canal: CanalAtendimento, tabela: string) =>
      supabase
        .channel(`atendimento-${canal}-${orgId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: tabela, filter: `org_id=eq.${orgId}` },
          (payload) => {
            if (payload.eventType === "DELETE") return;
            aplicar(mensagemDaLinha(canal, payload.new as Record<string, unknown>));
          },
        )
        .subscribe();

    const canais = [
      assinar("whatsapp", "whatsapp_messages"),
      assinar("instagram", "instagram_messages"),
    ];
    return () => { for (const c of canais) supabase.removeChannel(c); };
  }, [orgId, qc, ensaiando]);
}

/** Abrir a conversa é ler. A tela muda na hora e o banco vem atrás; em seguida caem os números da lateral. */
export function useMarcarConversaLida() {
  const { orgId } = useOrg();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (c: { canal: CanalAtendimento; contactId: string | null; identidade: string; ids: string[] }) =>
      atendimentoApi.marcarLida(c.canal, c.contactId, c.identidade),
    onMutate: ({ ids }) => {
      if (!orgId) return;
      const lidas = new Set(ids);
      qc.setQueryData<DadosDoAtendimento>(atendimentoKeys.tudo(orgId), (antes) =>
        antes
          ? { ...antes, mensagens: antes.mensagens.map((m) => (lidas.has(m.id) ? { ...m, lido: true } : m)) }
          : antes,
      );
    },
    /*
     * Erro aqui NÃO vira alarme na tela: marcar como lida é efeito de ter aberto a
     * conversa, não algo que a pessoa pediu. Declarar `onError` tira esta mutação
     * da rede de segurança do `MutationCache`.
     */
    onError: (e) => console.warn("[Atendimento] não consegui marcar como lida", mensagemErro(e)),
    onSettled: () => {
      if (!orgId) return;
      void qc.invalidateQueries({ queryKey: [...atendimentoKeys.tudo(orgId), "lateral-nao-lidas"] });
    },
  });
}

/** Cadastra quem escreveu; a conversa passa a ter nome e ficha. */
export function useCadastrarDaConversa() {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: { canal: CanalAtendimento; identidade: string; nome: string }) =>
      atendimentoApi.cadastrarDaConversa(c.canal, c.identidade, c.nome),
    onSuccess: async () => {
      if (!orgId) return;
      void qc.invalidateQueries({ queryKey: ["contacts"] });
      await reler(qc, orgId);
    },
    onError: () => { /* a janela mostra o motivo */ },
  });
}

/** Troca quem cuida da pessoa. A lista muda na hora e volta atrás se o banco recusar. */
export function useDefinirResponsavel() {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const chave = atendimentoKeys.tudo(orgId ?? "");
  const pintar = (contactId: string, ownerId: string | null) =>
    qc.setQueryData<DadosDoAtendimento>(chave, (antes) => {
      const contato = antes?.contatos[contactId];
      return antes && contato
        ? { ...antes, contatos: { ...antes.contatos, [contactId]: { ...contato, owner_id: ownerId } } }
        : antes;
    });
  return useMutation({
    mutationFn: (c: { contactId: string; ownerId: string | null }) => contactsApi.updateOwner([c.contactId], c.ownerId),
    onMutate: ({ contactId, ownerId }) => {
      const antes = qc.getQueryData<DadosDoAtendimento>(chave)?.contatos[contactId]?.owner_id ?? null;
      pintar(contactId, ownerId);
      return { antes };
    },
    onError: (_e, { contactId }, contexto) => pintar(contactId, contexto?.antes ?? null),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
}
