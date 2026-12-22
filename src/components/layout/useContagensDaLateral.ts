import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";

/**
 * Os números ao lado dos itens da lateral e o nome da organização no topo.
 *
 * TRÊS consultas independentes: a lateral aparece em toda tela, e uma falha
 * (rede, coluna ainda não migrada) tem de apagar só o seu número -- nunca a
 * navegação. Por isso cada uma devolve `null` em vez de lançar, e `null` quer
 * dizer "não mostra selo", não "zero".
 *
 * Sem realtime de propósito: uma assinatura por aba em `activities` e
 * `whatsapp_messages` da organização inteira, para desenhar dois números, custa
 * mais do que vale. O intervalo de 60s é o mesmo do sininho, e as chaves moram
 * sob os prefixos que as telas já invalidam ao mexer (`activities`,
 * `atendimento`), então concluir uma atividade atualiza o selo na hora.
 */
const MINUTO = 60_000;

/**
 * Atividades atrasadas da ORGANIZAÇÃO, com o mesmo critério do cartão
 * "Pendências" do painel (sem `completed_at`, prazo vencido). Critério diferente
 * faria a lateral dizer 5 e o painel dizer 3 na mesma tela.
 */
export function useAtrasadasDaLateral() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["activities", orgId ?? "", "lateral-atrasadas"],
    enabled: !!orgId,
    refetchInterval: MINUTO,
    queryFn: async (): Promise<number | null> => {
      const { count, error } = await supabase
        .from("activities")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId!)
        .is("completed_at", null)
        .lt("due_date", new Date().toISOString());
      return error ? null : count ?? 0;
    },
  });
}

/**
 * Mensagens de WhatsApp e Instagram RECEBIDAS que ninguém abriu (`lida_em` nulo).
 * E-mail fica de fora: boletim não lido não é gente esperando resposta.
 *
 * A coluna nasce em 20261021120000 (WhatsApp) e 20261222130000 (Instagram). Sem
 * ela o PostgREST responde 42703: o canal sai da soma, e sem o WhatsApp o selo
 * some em vez de mostrar um número inventado.
 */
export function useNaoLidasDaLateral() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["atendimento", orgId ?? "", "lateral-nao-lidas"],
    enabled: !!orgId,
    refetchInterval: MINUTO,
    retry: false,
    queryFn: async (): Promise<number | null> => {
      const contar = (tabela: "whatsapp_messages" | "instagram_messages") => supabase
        .from(tabela)
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId!)
        .eq("direction", "inbound")
        .is("lida_em", null);
      const [whatsapp, instagram] = await Promise.all([contar("whatsapp_messages"), contar("instagram_messages")]);
      return whatsapp.error ? null : (whatsapp.count ?? 0) + (instagram.count ?? 0);
    },
  });
}
