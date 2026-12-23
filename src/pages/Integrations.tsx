import type { ReactNode } from "react";
import { ApiKeysTab } from "@/components/integrations/ApiKeysTab";
import { ImportExportTab } from "@/components/integrations/ImportExportTab";
import { IntegrationsTab } from "@/components/integrations/IntegrationsTab";
import { LeadCaptureTab } from "@/components/integrations/LeadCaptureTab";
import { TrackingTab } from "@/components/integrations/TrackingTab";
import { WebhooksTab } from "@/components/integrations/WebhooksTab";
import { SeDesligado } from "@/components/padrao";
import { TelaDaSecao, useSecaoAberta } from "@/components/settings/ConfiguracoesLayout";
import { useAuth } from "@/contexts/AuthContext";
import { useOrg } from "@/hooks/useOrg";

/** O grupo "Integrações" das Configurações. Cada seção do menu é um `?aba=` daqui. */
export default function Integrations() {
  const { user } = useAuth();
  const { orgId } = useOrg();
  const { aba = "integrations" } = useSecaoAberta();
  const telas: Record<string, ReactNode> = {
    integrations: <IntegrationsTab />,
    "lead-capture": <LeadCaptureTab orgId={orgId} />,
    tracking: <TrackingTab orgId={orgId} />,
    api: <><SeDesligado recurso="api" /><ApiKeysTab orgId={orgId} userId={user?.id} /><WebhooksTab orgId={orgId} /></>,
    "import-export": <ImportExportTab orgId={orgId} />,
  };
  return <TelaDaSecao>{telas[aba]}</TelaDaSecao>;
}
