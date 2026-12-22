import { AuditoriaTab } from "@/components/settings/AuditoriaTab";
import { TelaDaSecao, useSecaoAberta } from "@/components/settings/ConfiguracoesLayout";
import SessionsPanel from "@/components/settings/SessionsPanel";
import { useAuth } from "@/contexts/AuthContext";

/** Sessões é de todos (cada pessoa vê as suas); a auditoria, só de quem administra. */
export default function SecuritySettings() {
  const { isAdmin } = useAuth();
  const { aba } = useSecaoAberta();
  return <TelaDaSecao>{aba === "audit" ? <AuditoriaTab /> : <SessionsPanel isAdmin={isAdmin} />}</TelaDaSecao>;
}
