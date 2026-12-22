import { useQueryClient } from "@tanstack/react-query";
import type { AcaoDoGmail } from "@/components/email/caixa";
import { ToastAction } from "@/components/ui/toast";
import { atendimentoKeys } from "@/hooks/queries/useAtendimento";
import { emailsKeys } from "@/hooks/queries/useEmails";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { emailsApi, type Email } from "@/lib/api/emails";
import { erroDaFuncao } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

/**
 * O EFEITO LOCAL DE CADA AÇÃO, espelhando `LOCAL` de `gmail-modify`: a tela muda no clique,
 * e não depois da ida ao Gmail.
 *
 * Duplicar o mapa é dívida assumida: o servidor roda no Deno e não dá para importar de
 * `supabase/functions` sem puxar o mundo dele para o build. Um teste compara os dois.
 */
const EFEITO_LOCAL: Record<AcaoDoGmail, Partial<Email>> = {
  arquivar: { is_archived: true },
  desarquivar: { is_archived: false },
  ler: { is_read: true },
  nao_ler: { is_read: false },
  spam: { is_spam: true, is_read: true },
  nao_spam: { is_spam: false },
  lixeira: { is_trashed: true },
  restaurar: { is_trashed: false, is_archived: false, is_spam: false },
  favoritar: { is_starred: true },
  desfavoritar: { is_starred: false },
  mover_para_pasta: { is_archived: true },
  tirar_da_pasta: { is_archived: false },
};

/** O aviso de cada ação e o que a desfaz. Quem não está aqui muda à vista e dispensa aviso. */
const AVISOS: Partial<Record<AcaoDoGmail, { um: string; varios: string; desfaz?: AcaoDoGmail }>> = {
  arquivar: { um: "E-mail arquivado", varios: "arquivados", desfaz: "desarquivar" },
  desarquivar: { um: "De volta à caixa de entrada", varios: "de volta à caixa de entrada", desfaz: "arquivar" },
  spam: { um: "Marcado como spam", varios: "marcados como spam", desfaz: "nao_spam" },
  nao_spam: { um: "Retirado do spam", varios: "retirados do spam" },
  lixeira: { um: "Movido para a lixeira", varios: "movidos para a lixeira", desfaz: "restaurar" },
  restaurar: { um: "Restaurado para a caixa de entrada", varios: "restaurados para a caixa de entrada" },
};

/** O Google responde em inglês. O caso comum é a mensagem ter sido apagada no próprio Gmail. */
const emPortugues = (motivo: string) => (/not found/i.test(motivo) ? "Esta mensagem não está mais na sua conta do Gmail." : motivo);

export function useAcoesDeEmail() {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const { toast } = useToast();
  const agir = useAcao();
  const chave = emailsKeys.all(orgId ?? "");

  const mudarNaTela = (ids: string[], efeito: Partial<Email>) => {
    const alvo = new Set(ids);
    qc.setQueryData<Email[]>(chave, (lista) => lista?.map((e) => (alvo.has(e.id) ? { ...e, ...efeito } : e)));
  };
  /** Sem `await`: a tela já mostra o resultado, e isto é só reconciliação. O Atendimento lê as mesmas linhas. */
  const reler = () => {
    void qc.invalidateQueries({ queryKey: emailsKeys.all(orgId ?? "") });
    void qc.invalidateQueries({ queryKey: atendimentoKeys.tudo(orgId ?? "") });
  };

  /**
   * A ação vai ao GMAIL, e só depois o servidor grava o reflexo no banco. Se o Google recusar,
   * nada é gravado e a tela volta: é o que impede a caixa daqui de divergir da de lá.
   */
  const noGmail = async (ids: string[], acao: AcaoDoGmail, opcoes: { labelId?: string; calado?: boolean } = {}): Promise<boolean> => {
    // Uma releitura em voo chegaria depois e desfaria a mudança na tela.
    await qc.cancelQueries({ queryKey: chave });
    const antes = new Map((qc.getQueryData<Email[]>(chave) ?? []).filter((e) => ids.includes(e.id)).map((e) => [e.id, e]));
    mudarNaTela(ids, EFEITO_LOCAL[acao]);

    const res = await supabase.functions.invoke("gmail-modify", { body: { ids, acao, label_id: opcoes.labelId } });
    const data = res.data as { ok?: boolean; aplicados?: number; falhas?: { erro: string }[] } | null;
    if (res.error || !data?.ok) {
      if (opcoes.calado) return false;
      // Só as linhas desta ação: a lista inteira levaria junto o que outra ação mudou no meio.
      qc.setQueryData<Email[]>(chave, (lista) => lista?.map((e) => antes.get(e.id) ?? e));
      toast({
        title: "O Gmail não aceitou a ação",
        description: emPortugues(data?.falhas?.[0]?.erro ?? (await erroDaFuncao(res)) ?? "Motivo não informado."),
        variant: "destructive",
      });
      return false;
    }
    // Falha parcial merece aviso: calada, pareceria que tudo passou. A releitura mostra quais ficaram.
    if (data.falhas?.length && !opcoes.calado) {
      toast({ title: `${data.aplicados} de ${ids.length} e-mails atualizados`, description: emPortugues(data.falhas[0].erro), variant: "destructive" });
    }
    reler();
    return true;
  };

  const executar = async (ids: string[], acao: AcaoDoGmail): Promise<boolean> => {
    if (!(await noGmail(ids, acao))) return false;
    const aviso = AVISOS[acao];
    if (aviso) {
      toast({
        title: ids.length === 1 ? aviso.um : `${ids.length} ${pluralizar(ids.length, "e-mail")} ${aviso.varios}`,
        action: aviso.desfaz && <ToastAction altText="Desfazer" onClick={() => void noGmail(ids, aviso.desfaz!)}>Desfazer</ToastAction>,
      });
    }
    return true;
  };

  /** Abrir é ler. Se o Gmail falhar, vale ao menos aqui: ninguém pediu isto, então não há aviso. */
  const marcarLido = async (id: string) => {
    if (await noGmail([id], "ler", { calado: true })) return;
    await emailsApi.update([id], { is_read: true }).catch(() => {});
    reler();
  };

  const mover = async (ids: string[], pasta: { id: string; nome: string }) => {
    const ok = await noGmail(ids, "mover_para_pasta", { labelId: pasta.id });
    if (ok) toast({ title: `Movido para ${pasta.nome}` });
    return ok;
  };

  /** Importância e adiamento só existem no CRM: não há o que levar ao Gmail. */
  const soNoCrm = async (id: string, patch: Partial<Pick<Email, "importance" | "snoozed_until">>, ok?: string) => {
    mudarNaTela([id], patch);
    const deu = await agir(() => emailsApi.update([id], patch), { ok, erro: "O e-mail não foi atualizado" });
    reler();
    return deu;
  };

  const remover = async (id: string) => {
    const deu = await agir(() => emailsApi.deleteById(id), { ok: "Removido do CRM", erro: "O e-mail não foi removido" });
    reler();
    return deu;
  };

  return { executar, marcarLido, mover, soNoCrm, remover, reler };
}
