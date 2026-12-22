import { useState, type FormEvent } from "react";
import type { DadosDoWhatsapp } from "@/components/crm/WhatsAppCard";
import { LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { LinkExterno, Passos } from "@/components/integrations/Passos";
import { BarraDeMensagem, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";
import { gravar, mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

const WEBHOOK = `${(import.meta.env.VITE_SUPABASE_URL as string) || ""}/functions/v1/whatsapp-webhook`;

function tokenNovo() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** A API oficial, dentro da gaveta do WhatsApp. */
export function WhatsAppOfficialCard({ config, reler }: { config: DadosDoWhatsapp["oficial"]; reler: () => Promise<unknown> }) {
  const { orgId } = useOrg();
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const [numero, setNumero] = useState(config?.phone_number_id ?? "");
  const [conta, setConta] = useState(config?.waba_id ?? "");
  const [verificacao] = useState(() => config?.webhook_verify_token || tokenNovo());
  const [ocupado, setOcupado] = useState(false);
  const [desconectando, setDesconectando] = useState(false);
  const ativo = !!config?.is_active;

  if (!isAdmin) {
    return ativo ? null : <p className="text-sm text-muted-foreground">O WhatsApp da empresa ainda não foi configurado. Peça a quem administra a conta.</p>;
  }

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !numero.trim() || !conta.trim() || ocupado) return;
    setOcupado(true);
    const linha = { phone_number_id: numero.trim(), waba_id: conta.trim(), webhook_verify_token: verificacao, is_active: true };
    await agir(
      () => config
        ? gravar(supabase.from("whatsapp_config").update(linha).eq("id", config.id))
        : gravar(supabase.from("whatsapp_config").insert({ org_id: orgId, ...linha })),
      { ok: "WhatsApp salvo", detalhe: "Clique em Testar para conferir com a Meta.", erro: "Não foi possível salvar" },
    );
    setOcupado(false);
    void reler();
  };

  const testar = async () => {
    setOcupado(true);
    try {
      const r = await chamarFuncao<{ phone?: { display_phone_number?: string }; templates_synced?: number }>("whatsapp-templates-sync");
      const modelos = r?.templates_synced ?? 0;
      toast({ title: "Tudo certo com a Meta", description: `${r?.phone?.display_phone_number ?? "Número conectado"}, ${modelos} ${pluralizar(modelos, "modelo de mensagem", "modelos de mensagem")}.` });
    } catch (e) {
      toast({ title: "A Meta recusou", description: mensagemErro(e), variant: "destructive" });
    }
    setOcupado(false);
    void reler();
  };

  const desconectar = async () => {
    const ok = await agir(() => gravar(supabase.from("whatsapp_config").update({ is_active: false }).eq("id", config!.id)),
      { ok: "WhatsApp desconectado", erro: "Não foi possível desconectar" });
    if (ok) setDesconectando(false);
    void reler();
  };

  return (
    <form onSubmit={(e) => void salvar(e)} className="space-y-5">
      {ativo && config?.display_phone_number && (
        <BarraDeMensagem tom="sucesso">{config.display_phone_number}{config.verified_name && `, ${config.verified_name}`}</BarraDeMensagem>
      )}
      {!ativo && (
        <Passos passos={[
          { titulo: "Crie o app na Meta", detalhe: <>Em <LinkExterno href="https://developers.facebook.com/apps">developers.facebook.com/apps</LinkExterno>, crie ou escolha um app e adicione o produto WhatsApp.</> },
          { titulo: "Guarde o token no servidor", detalhe: <>Gere um token permanente com as permissões <code className="text-xs">whatsapp_business_messaging</code> e <code className="text-xs">whatsapp_business_management</code>, e salve no Supabase como <code className="text-xs">META_WHATSAPP_TOKEN</code>.</> },
          { titulo: "Copie os dois IDs", detalhe: "Eles ficam na página do WhatsApp, dentro do app. Cole nos campos abaixo." },
        ]} />
      )}
      <Campo rotulo="Phone Number ID">
        <Input autoComplete="off" inputMode="numeric" className="font-mono" placeholder="123456789012345" value={numero} onChange={(e) => setNumero(e.target.value)} />
      </Campo>
      <Campo rotulo="WhatsApp Business Account ID">
        <Input autoComplete="off" inputMode="numeric" className="font-mono" placeholder="987654321098765" value={conta} onChange={(e) => setConta(e.target.value)} />
      </Campo>
      <section className="space-y-3">
        <div>
          <h3 className="vx-titulo-item">Recebimento de mensagens</h3>
          <p className="mt-1 text-sm text-muted-foreground">Salve aqui primeiro. Depois, no app da Meta, em WhatsApp, Configuração, cole os dois valores e assine o campo <strong className="font-semibold">messages</strong>.</p>
        </div>
        {[["URL de callback", WEBHOOK], ["Token de verificação", verificacao]].map(([rotulo, valor]) => (
          <div key={rotulo} className="space-y-1">
            <p className="text-sm font-medium">{rotulo}</p>
            <LinhaParaCopiar texto={valor} oQue={rotulo} />
          </div>
        ))}
      </section>
      <div className="flex flex-wrap justify-end gap-2">
        {ativo && <Button type="button" variant="outline" disabled={ocupado} onClick={() => setDesconectando(true)}>Desconectar</Button>}
        {ativo && <Button type="button" variant="outline" disabled={ocupado} onClick={() => void testar()}>Testar</Button>}
        <Button type="submit" disabled={ocupado || !numero.trim() || !conta.trim()}>Salvar</Button>
      </div>
      <ConfirmarExclusao aberto={desconectando} titulo="Desconectar o WhatsApp?" rotulo="Desconectar" onConfirmar={desconectar} onFechar={() => setDesconectando(false)}>
        O CRM para de enviar e receber por este número. O histórico das conversas continua aqui.
      </ConfirmarExclusao>
    </form>
  );
}
