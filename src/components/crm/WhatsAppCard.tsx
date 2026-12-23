import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { QrCode, Settings2, ShieldCheck, Smartphone } from "@/components/icones";
import { LinhaDeConexao } from "@/components/crm/LinhaDeConexao";
import { WhatsAppEvolutionCard } from "@/components/crm/WhatsAppEvolutionCard";
import { WhatsAppOfficialCard } from "@/components/crm/WhatsAppOfficialCard";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoWhatsApp } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LoadingState } from "@/components/layout/EstadoDaLista";
import { AbasSegmentadas, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { integracoesKey } from "@/hooks/queries/useIntegracoes";
import { useMembers } from "@/hooks/queries/useMembers";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";
import { formatarTelefone } from "@/lib/contato-formato";

type Caminho = "meta" | "evolution";

/**
 * O WhatsApp é UM número da empresa, e a equipe toda atende por ele: quem respondeu e quem
 * é o responsável ficam em cada conversa. Os números pessoais de antes aparecem no fim, para
 * quem administra desligar.
 *
 * Quem não administra lê só `whatsapp_connections`: a conta e a configuração antiga têm o
 * token de verificação, e a RLS não as devolve.
 */
function useWhatsapp() {
  const { orgId } = useOrg();
  const { user } = useAuth();
  return useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "whatsapp", user?.id],
    enabled: !!orgId && !!user,
    queryFn: async () => {
      const [conta, conexoes, antiga] = await Promise.all([
        supabase.from("whatsapp_business_accounts").select("id, provider, waba_id, server_url, webhook_verify_token, is_active").eq("org_id", orgId!).maybeSingle().throwOnError(),
        supabase.from("whatsapp_connections").select("id, user_id, scope_type, provider, instance_name, phone_number_id, display_phone_number, verified_name").eq("org_id", orgId!).eq("is_active", true).throwOnError(),
        supabase.from("whatsapp_config").select("waba_id, display_phone_number, verified_name, is_active").eq("org_id", orgId!).maybeSingle().throwOnError(),
      ]);
      const lista = conexoes.data ?? [];
      return {
        conta: conta.data?.is_active ? conta.data : null,
        numero: lista.find((c) => c.scope_type === "org") ?? null,
        pessoais: lista.filter((c) => c.scope_type !== "org"),
        antiga: antiga.data?.is_active ? antiga.data : null,
      };
    },
  });
}
export type DadosDoWhatsapp = NonNullable<ReturnType<typeof useWhatsapp>["data"]>;

export function WhatsAppCard() {
  const { orgId } = useOrg();
  const { isAdmin } = useAuth();
  const { abrir, aberto } = useContextoDoPainel();
  const cache = useQueryClient();
  const { data, isPending } = useWhatsapp();
  const [escolha, setEscolha] = useState<Caminho | null>(null);
  useEffect(() => { if (aberto === "whatsapp") setEscolha(null); }, [aberto]);

  const reler = async () => {
    // O Atendimento guarda se há WhatsApp e se ele responde a qualquer hora.
    void cache.invalidateQueries({ queryKey: ["atendimento-canais"] });
    await cache.invalidateQueries({ queryKey: integracoesKey(orgId ?? "") });
  };
  const daConta: Caminho | null = data?.conta ? (data.conta.provider === "evolution" ? "evolution" : "meta") : null;
  const emUso = daConta ?? (data?.antiga ? "meta" : null);
  const caminho = escolha ?? emUso ?? "evolution";
  const telefone = data?.numero?.display_phone_number ?? (data?.numero ? null : data?.antiga?.display_phone_number);
  const ligado = !!data?.numero || !!data?.antiga;

  const resumo = ligado ? `${telefone ? formatarTelefone(telefone) : "Número conectado"}, para a equipe toda`
    : emUso ? "Falta conectar o número da empresa"
    : "Um número da empresa, a equipe toda atendendo";
  const estado = ligado ? "ativo" as const : "disponivel" as const;

  return (
    <>
      <CartaoDeIntegracao
        recurso="whatsapp" icone={LogoWhatsApp} nome="WhatsApp" descricao={isPending && !!orgId ? undefined : resumo} estado={estado}
        acoes={<Button variant="outline" size="sm" onClick={() => abrir("whatsapp")}><Settings2 />{!isAdmin ? "Ver" : ligado ? "Gerenciar" : "Conectar"}</Button>}
      />
      <PainelDeIntegracao chave="whatsapp" nome="WhatsApp da empresa" icone={LogoWhatsApp} descricao={resumo} estado={estado}>
        {!data ? <LoadingState linhas={4} /> : !isAdmin ? (
          <p className="text-sm text-muted-foreground">
            {ligado
              ? "Você já atende por este número, em Atendimento. Cada conversa tem um responsável, e o cliente vê sempre o número da empresa."
              : "O WhatsApp da empresa ainda não está conectado. Peça a quem administra a conta."}
          </p>
        ) : (
          <>
            {!emUso && (
              <>
                <AbasSegmentadas rotulo="Como conectar" valor={caminho} onChange={(v) => setEscolha(v as Caminho)}
                  abas={[
                    { valor: "evolution", rotulo: "QR code", icone: <QrCode aria-hidden="true" /> },
                    { valor: "meta", rotulo: "API oficial", icone: <ShieldCheck aria-hidden="true" /> },
                  ]} />
                {/* As duas parecem equivalentes e não são: a diferença aparece antes de configurar. */}
                <p className="text-sm text-muted-foreground">
                  {caminho === "meta"
                    ? "Sem risco para o número. Depois de 24 horas sem o cliente escrever, só dá para retomar com um modelo aprovado pela Meta, que cobra por conversa."
                    : "O número da empresa continua no celular, com texto livre a qualquer hora. Precisa de um servidor próprio e usa o WhatsApp Web, o que viola os termos da Meta e pode derrubar o número."}
                </p>
              </>
            )}
            {caminho === "meta"
              ? <WhatsAppOfficialCard dados={data} reler={reler} />
              : <WhatsAppEvolutionCard dados={data} reler={reler} />}
            {data.pessoais.length > 0 && <NumerosPessoais numeros={data.pessoais} reler={reler} />}
          </>
        )}
      </PainelDeIntegracao>
    </>
  );
}

/** O que sobrou de quando cada pessoa conectava o próprio aparelho. */
function NumerosPessoais({ numeros, reler }: { numeros: DadosDoWhatsapp["pessoais"]; reler: () => Promise<unknown> }) {
  const { data: membros = [] } = useMembers();
  const agir = useAcao();
  const [saindo, setSaindo] = useState<string | null>(null);
  const desconectar = async () => {
    const ok = await agir(() => chamarFuncao("whatsapp-disconnect", { connection_id: saindo }), { ok: "Número pessoal desconectado", erro: "Não deu para desconectar" });
    if (!ok) return;
    setSaindo(null);
    void reler();
  };
  return (
    <section className="space-y-3 border-t border-border pt-5">
      <div>
        <h3 className="vx-titulo-item">Números pessoais ainda ligados</h3>
        <p className="mt-1 text-sm text-muted-foreground">Só quem conectou envia por eles. Desconecte para todas as conversas passarem pelo número da empresa.</p>
      </div>
      {numeros.map((n) => (
        <LinhaDeConexao key={n.id} icone={Smartphone}
          titulo={n.display_phone_number ? formatarTelefone(n.display_phone_number) : "Aparelho conectado"}
          detalhe={membros.find((m) => m.id === n.user_id)?.name ?? n.verified_name}>
          <Button variant="outline" size="sm" onClick={() => setSaindo(n.id)}>Desconectar</Button>
        </LinhaDeConexao>
      ))}
      <ConfirmarExclusao aberto={saindo !== null} rotulo="Desconectar" titulo="Desconectar este número pessoal?" onConfirmar={desconectar} onFechar={() => setSaindo(null)}>
        O CRM para de enviar e receber por ele. O histórico das conversas continua aqui.
      </ConfirmarExclusao>
    </section>
  );
}
