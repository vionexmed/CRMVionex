/**
 * Configurações: as seções que não têm rota própria. O menu e os endereços ficam em
 * `components/settings/secoes.ts`.
 *
 * A empresa é configurada UMA vez, por quem administra, e todo mundo herda. Perfil e
 * Aparência são de cada pessoa e valem para qualquer papel.
 */
import type { ReactNode } from "react";
import { AgenteTab } from "@/components/settings/AgenteTab";
import { AppearanceTab } from "@/components/settings/AppearanceTab";
import { AutomacoesTab } from "@/components/settings/AutomacoesTab";
import { TelaDaSecao, useSecaoAberta } from "@/components/settings/ConfiguracoesLayout";
import { CustomFieldsTab } from "@/components/settings/CustomFieldsTab";
import { EmailSignatureTab } from "@/components/settings/EmailSignatureTab";
import { GeneralTab } from "@/components/settings/GeneralTab";
import { PipelinesTab } from "@/components/settings/PipelinesTab";
import { ProfileTab } from "@/components/settings/ProfileTab";
import { useAuth } from "@/contexts/AuthContext";
import { useOrg } from "@/hooks/useOrg";

export default function Settings() {
  const { user, profile } = useAuth();
  const { orgId } = useOrg();
  const { aba = "profile" } = useSecaoAberta();
  const telas: Record<string, ReactNode> = {
    profile: <ProfileTab userId={user?.id} profile={profile} />,
    appearance: <AppearanceTab />,
    general: <GeneralTab orgId={orgId} />,
    pipelines: <PipelinesTab orgId={orgId} />,
    "custom-fields": <CustomFieldsTab orgId={orgId} />,
    automacoes: <AutomacoesTab />,
    agente: <AgenteTab orgId={orgId} />,
    "email-signature": <EmailSignatureTab orgId={orgId} />,
  };
  return <TelaDaSecao>{telas[aba]}</TelaDaSecao>;
}
