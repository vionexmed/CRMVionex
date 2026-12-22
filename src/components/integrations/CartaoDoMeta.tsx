import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Settings2 } from "@/components/icones";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoMeta } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LinkExterno } from "@/components/integrations/Passos";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIntegracao, useRelerIntegracoes } from "@/hooks/queries/useIntegracoes";
import { useAcao } from "@/hooks/useAcao";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";
import { gravar, mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

const DESCRICAO = "Campanhas, conjuntos e métricas de anúncio";

export function CartaoDoMeta() {
  const { abrir, aberto, fechar } = useContextoDoPainel();
  const { data: cfg } = useIntegracao("meta");
  const reler = useRelerIntegracoes();
  const cache = useQueryClient();
  const agir = useAcao();
  const { toast } = useToast();
  const [token, setToken] = useState("");
  const [conta, setConta] = useState("");
  const [ocupado, setOcupado] = useState<"salvar" | "sincronizar" | null>(null);

  const contaSalva = String(cfg?.config?.ad_account_id ?? "");
  // O token abre sempre vazio: fica em `org_secrets`, que o navegador não lê.
  useEffect(() => {
    if (aberto === "meta") { setToken(""); setConta(contaSalva); }
  }, [aberto, contaSalva]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim() || ocupado) return;
    setOcupado("salvar");
    // A função confere o token com a Meta antes de gravar: vencido ou sem permissão falha aqui.
    const ok = await agir(() => chamarFuncao("meta-ads-save", { access_token: token.trim(), ad_account_id: conta.trim() }),
      { ok: "Meta Ads conectado", detalhe: "Clique em Sincronizar para trazer as campanhas.", erro: "Não foi possível conectar" });
    setOcupado(null);
    if (!ok) return;
    void reler();
    fechar();
  };

  const alternar = async (ligado: boolean) => {
    if (!cfg) return;
    await agir(() => gravar(supabase.from("integration_configs").update({ is_active: ligado }).eq("id", cfg.id)), { erro: "Não foi possível mudar a integração" });
    void reler();
  };

  const sincronizar = async () => {
    setOcupado("sincronizar");
    try {
      const r = await chamarFuncao<{ campaigns_count?: number; warnings?: string[] }>("meta-ads-sync", {});
      const campanhas = r?.campaigns_count ?? 0;
      const avisos = r?.warnings ?? [];
      toast({
        title: avisos.length > 0 ? "Sincronizado em parte" : "Meta Ads sincronizado",
        description: avisos[0] ?? `${campanhas} ${pluralizar(campanhas, "campanha")} em Relatórios, na aba Marketing.`,
      });
      void cache.invalidateQueries({ queryKey: ["marketing"] });
    } catch (e) {
      toast({ title: "Não foi possível sincronizar", description: mensagemErro(e), variant: "destructive" });
    }
    setOcupado(null);
  };

  const ativo = !!cfg?.is_active;
  return (
    <>
      <CartaoDeIntegracao
        icone={LogoMeta} nome="Meta Ads" descricao={DESCRICAO} estado={ativo ? "ativo" : "disponivel"}
        aoAlternar={cfg ? (v) => void alternar(v) : undefined}
        acoes={
          <>
            <Button variant="outline" size="sm" onClick={() => abrir("meta")}><Settings2 />{cfg ? "Gerenciar" : "Conectar"}</Button>
            {ativo && (
              <Button variant="ghost" size="sm" disabled={ocupado !== null} onClick={() => void sincronizar()}>
                <RefreshCw className={ocupado === "sincronizar" ? "animate-spin" : undefined} />{ocupado === "sincronizar" ? "Sincronizando…" : "Sincronizar"}
              </Button>
            )}
          </>
        }
      />
      <PainelDeIntegracao
        chave="meta" nome="Meta Ads" icone={LogoMeta} descricao={DESCRICAO} estado={ativo ? "ativo" : "disponivel"}
        aoAlternarAtivo={cfg ? (v) => void alternar(v) : undefined}
        rodape={
          <>
            <Button variant="outline" onClick={fechar}>Cancelar</Button>
            <Button type="submit" form="form-meta" disabled={!token.trim() || ocupado !== null}>{ocupado === "salvar" ? "Conferindo…" : "Salvar"}</Button>
          </>
        }
      >
        <form id="form-meta" onSubmit={(e) => void salvar(e)} className="space-y-4">
          <Campo rotulo="Token de acesso" ajuda={
            <>Precisa da permissão <strong className="font-semibold">ads_read</strong>. Gere no <LinkExterno href="https://developers.facebook.com/tools/explorer/">Meta Graph API Explorer</LinkExterno>.{cfg && " Por segurança, o token salvo não aparece: cole de novo para mudar algo."}</>
          }>
            <Input type="password" autoComplete="off" className="font-mono" placeholder="EAAxxxxxx..." value={token} onChange={(e) => setToken(e.target.value)} />
          </Campo>
          <Campo rotulo="ID da conta de anúncio" ajuda="No Business Manager, em Contas de anúncio. Só o número já serve.">
            <Input autoComplete="off" className="font-mono" placeholder="act_123456789" value={conta} onChange={(e) => setConta(e.target.value)} />
          </Campo>
        </form>
      </PainelDeIntegracao>
    </>
  );
}
