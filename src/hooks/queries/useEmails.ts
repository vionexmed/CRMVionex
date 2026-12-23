import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { emailConnectionsApi, emailsApi } from "@/lib/api/emails";
import { useOrg } from "@/hooks/useOrg";

export const emailsKeys = {
  all: (orgId: string) => ["emails", orgId] as const,
  noTexto: (orgId: string, termo: string) => ["emails-no-texto", orgId, termo] as const,
  corpos: (orgId: string, ids: string[]) => ["emails-corpos", orgId, ids] as const,
  connections: (orgId: string) => ["email-connections", orgId] as const,
};

/** As contas de e-mail conectadas na empresa, uma por pessoa. */
export function useEmailConnections() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: emailsKeys.connections(orgId ?? ""),
    queryFn: () => emailConnectionsApi.list(orgId!),
    enabled: !!orgId,
    staleTime: 60 * 1000,
  });
}

export function useEmails() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: emailsKeys.all(orgId ?? ""),
    queryFn: () => emailsApi.list(orgId!),
    enabled: !!orgId,
    // O Gmail é lido por um agendamento no servidor: sem isto, e-mail novo só aparecia ao recarregar.
    refetchInterval: 120_000,
  });
}

/** Ids dos e-mails com o termo no texto. Só a partir de três letras: com menos, tudo casa. */
export function useEmailsNoTexto(termo: string) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: emailsKeys.noTexto(orgId ?? "", termo),
    queryFn: () => emailsApi.comNoTexto(orgId!, termo),
    enabled: !!orgId && termo.length >= 3,
    placeholderData: keepPreviousData,
  });
}

/** O corpo dos e-mails que a tela vai mostrar. Mensagem não muda depois de gravada. */
export function useCorposDeEmail(ids: string[]) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: emailsKeys.corpos(orgId ?? "", ids),
    queryFn: () => emailsApi.corpos(ids),
    enabled: !!orgId && ids.length > 0,
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
}
