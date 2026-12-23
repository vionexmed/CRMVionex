import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { avisar } from "@/components/padrao/avisar";
import { useAuth } from "@/contexts/AuthContext";
import { useInvalidarOrcamentos } from "@/hooks/queries/useOrcamentos";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { EventoDoOrcamento } from "@/lib/api/orcamentos";

const O_QUE_HOUVE: Record<string, (quem: string, n: number) => string> = {
  visto: (_, n) => `O cliente abriu o orçamento ${n}`,
  mensagem: (quem, n) => `${quem} perguntou no orçamento ${n}`,
  renovar: (quem, n) => `${quem} pediu para atualizar o orçamento ${n}`,
  aprovado: (quem, n) => `${quem} aprovou o orçamento ${n}`,
  recusado: (quem, n) => `${quem} recusou o orçamento ${n}`,
  pagamento: (quem, n) => `${quem} avisou que pagou o orçamento ${n}`,
};

/**
 * O cliente está com a página aberta AGORA: quem é responsável fica sabendo na hora, em qualquer
 * tela. Orçamento sem responsável avisa todo mundo. Uma assinatura só por aba, montada na casca.
 */
export function AvisosDoOrcamento(): null {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const navigate = useNavigate();
  const invalidar = useInvalidarOrcamentos();
  const aoChegar = useRef<(e: EventoDoOrcamento) => void>();
  aoChegar.current = async (e) => {
    if (e.autor !== "cliente" || !O_QUE_HOUVE[e.tipo]) return;
    invalidar();
    const { data: o } = await supabase.from("orcamentos").select("numero, owner_id").eq("id", e.orcamento_id).maybeSingle();
    if (!o || (o.owner_id && o.owner_id !== user?.id)) return;
    avisar({
      titulo: O_QUE_HOUVE[e.tipo](e.nome ?? "O cliente", o.numero), detalhe: e.texto?.slice(0, 140) || undefined,
      acao: { rotulo: "Abrir", aoClicar: () => navigate(`/orcamentos?id=${e.orcamento_id}`) },
    });
  };

  useEffect(() => {
    if (!orgId) return;
    const canal = supabase.channel(`orcamento_eventos:${orgId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orcamento_eventos", filter: `org_id=eq.${orgId}` }, (m) => aoChegar.current?.(m.new as EventoDoOrcamento))
      .subscribe();
    return () => { void supabase.removeChannel(canal); };
  }, [orgId]);
  return null;
}
