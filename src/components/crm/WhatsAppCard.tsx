import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, Settings2, ShieldCheck } from "@/components/icones";
import { WhatsAppEvolutionCard } from "@/components/crm/WhatsAppEvolutionCard";
import { WhatsAppOfficialCard } from "@/components/crm/WhatsAppOfficialCard";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoWhatsApp } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LoadingState } from "@/components/layout/EstadoDaLista";
import { AbasSegmentadas, BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { integracoesKey } from "@/hooks/queries/useIntegracoes";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { pluralizar } from "@/lib/formato";

type Caminho = "meta" | "evolution";

/**
 * Três fontes, porque as três existem em produção: `whatsapp_business_accounts` (a conta e o
 * caminho escolhido), `whatsapp_connections` (o aparelho de cada pessoa) e `whatsapp_config` (a
 * API oficial cadastrada pela empresa). Ignorar a última diria "desconectado" a quem está enviando.
 */
function useWhatsapp() {
  const { orgId } = useOrg();
  const { user } = useAuth();
  return useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "whatsapp", user?.id],
    enabled: !!orgId && !!user,
    queryFn: async () => {
      const [conta, aparelhos, oficial] = await Promise.all([
        supabase.from("whatsapp_business_accounts").select("provider, server_url, is_active").eq("org_id", orgId!).maybeSingle().throwOnError(),
        supabase.from("whatsapp_connections").select("id, user_id, instance_name, display_phone_number, verified_name").eq("org_id", orgId!).eq("is_active", true).throwOnError(),
        supabase.from("whatsapp_config").select("id, phone_number_id, waba_id, display_phone_number, verified_name, webhook_verify_token, is_active").eq("org_id", orgId!).maybeSingle().throwOnError(),
      ]);
      const lista = aparelhos.data ?? [];
      return {
        conta: conta.data,
        aparelhos: lista.length,
        meuAparelho: lista.find((a) => a.user_id === user!.id) ?? null,
        oficial: oficial.data,
      };
    },
  });
}
export type DadosDoWhatsapp = NonNullable<ReturnType<typeof useWhatsapp>["data"]>;

export function WhatsAppCard() {
  const { orgId } = useOrg();
  const { abrir, aberto } = useContextoDoPainel();
  const cache = useQueryClient();
  const { data, isPending } = useWhatsapp();
  const [escolha, setEscolha] = useState<Caminho | null>(null);
  useEffect(() => { if (aberto === "whatsapp") setEscolha(null); }, [aberto]);

  const reler = () => cache.invalidateQueries({ queryKey: integracoesKey(orgId ?? "") });
  const daConta: Caminho | null = data?.conta?.is_active ? (data.conta.provider === "evolution" ? "evolution" : "meta") : null;
  const emUso: Caminho | null = daConta ?? (data?.oficial?.is_active ? "meta" : null);
  const caminho = escolha ?? emUso ?? "meta";

  const numero = data?.oficial?.display_phone_number;
  const resumo = isPending && !!orgId ? "Verificando…"
    : !emUso ? "Pela API oficial da Meta ou por QR code"
    : (data?.aparelhos ?? 0) > 0 ? `${emUso === "evolution" ? "QR code" : "API oficial"}, ${data!.aparelhos} ${pluralizar(data!.aparelhos, "número conectado", "números conectados")}`
    : emUso === "evolution" ? "QR code, nenhum aparelho conectado"
    : `API oficial${numero ? `, ${numero}` : ""}`;
  const estado = emUso ? "ativo" as const : "disponivel" as const;

  return (
    <>
      <CartaoDeIntegracao
        icone={LogoWhatsApp} nome="WhatsApp" descricao={resumo} estado={estado}
        acoes={<Button variant="outline" size="sm" onClick={() => abrir("whatsapp")}><Settings2 />{emUso ? "Gerenciar" : "Conectar"}</Button>}
      />
      <PainelDeIntegracao chave="whatsapp" nome="WhatsApp" icone={LogoWhatsApp} descricao={resumo} estado={estado}>
        {!data ? <LoadingState linhas={4} /> : (
          <>
            <AbasSegmentadas rotulo="Como conectar" valor={caminho} onChange={(v) => setEscolha(v as Caminho)}
              abas={[
                { valor: "meta", rotulo: "API oficial", icone: <ShieldCheck aria-hidden="true" /> },
                { valor: "evolution", rotulo: "QR code", icone: <QrCode aria-hidden="true" /> },
              ]} />
            {/* As duas parecem equivalentes e não são: a diferença aparece antes de configurar. */}
            <p className="text-sm text-muted-foreground">
              {caminho === "meta"
                ? "Sem risco para o número. A primeira mensagem a quem não escreveu nas últimas 24 horas precisa de um modelo aprovado pela Meta, que cobra por conversa."
                : "Texto livre, com qualquer celular e sem aprovação. Precisa de um servidor próprio e usa o WhatsApp Web, o que viola os termos da Meta e pode derrubar o número."}
            </p>
            {emUso && emUso !== caminho ? (
              <BarraDeMensagem tom="atencao">
                A empresa está usando {emUso === "evolution" ? "o QR code" : "a API oficial"}. Desconecte antes de mudar de caminho.
              </BarraDeMensagem>
            ) : caminho === "meta"
              ? <WhatsAppOfficialCard config={data.oficial} reler={reler} />
              : <WhatsAppEvolutionCard dados={data} reler={reler} />}
          </>
        )}
      </PainelDeIntegracao>
    </>
  );
}
