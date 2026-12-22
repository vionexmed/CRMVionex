import { InstagramCard } from "@/components/crm/InstagramCard";
import { WhatsAppCard } from "@/components/crm/WhatsAppCard";
import { CartaoDoGoogle } from "@/components/integrations/CartaoDoGoogle";
import { CartaoDoMeta } from "@/components/integrations/CartaoDoMeta";
import { CartaoDoSlack } from "@/components/integrations/CartaoDoSlack";
import { CartaoDoTelefone } from "@/components/integrations/CartaoDoTelefone";
import { ProvedorDoPainel } from "@/components/integrations/PainelDeIntegracao";

/** Cada cartão traz a própria gaveta; o provedor garante que só uma fica aberta por vez. */
export function IntegrationsTab() {
  return (
    <ProvedorDoPainel>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <WhatsAppCard />
        <InstagramCard />
        <CartaoDoTelefone />
        <CartaoDoGoogle />
        <CartaoDoMeta />
        <CartaoDoSlack />
      </div>
    </ProvedorDoPainel>
  );
}
