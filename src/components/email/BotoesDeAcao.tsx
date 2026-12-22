import { forwardRef } from "react";
import { AlertOctagon, Archive, FolderInput, Inbox, MailOpen, MailUnread, RotateCcw, Trash2, type TipoIcone } from "@/components/icones";
import { BotaoDeIcone, type BotaoDeIconeProps } from "@/components/padrao";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Email } from "@/lib/api/emails";
import { acoesPara, type AcaoDoGmail } from "./caixa";
import { MoverParaPasta } from "./MoverParaPasta";

/** Botão só com ícone e a dica do que ele faz. */
export const BotaoComDica = forwardRef<HTMLButtonElement, Omit<BotaoDeIconeProps, "icone"> & { icone: TipoIcone; preenchido?: boolean }>(
  ({ icone: Icone, preenchido, ...props }, ref) => (
    <Tooltip>
      <TooltipTrigger asChild><BotaoDeIcone ref={ref} icone={<Icone aria-hidden="true" filled={preenchido} />} {...props} /></TooltipTrigger>
      <TooltipContent>{props["aria-label"]}</TooltipContent>
    </Tooltip>
  ),
);
BotaoComDica.displayName = "BotaoComDica";

const BOTOES: Partial<Record<AcaoDoGmail, { rotulo: string; icone: TipoIcone }>> = {
  arquivar: { rotulo: "Arquivar", icone: Archive },
  desarquivar: { rotulo: "Mover para a caixa de entrada", icone: Inbox },
  restaurar: { rotulo: "Restaurar", icone: RotateCcw },
  nao_spam: { rotulo: "Não é spam", icone: Inbox },
  lixeira: { rotulo: "Mover para a lixeira", icone: Trash2 },
  spam: { rotulo: "Marcar como spam", icone: AlertOctagon },
};

/** As mesmas ações para um e-mail aberto e para vários marcados. */
export function BotoesDeAcao({ emails, onAgir, onMover }: {
  emails: Email[];
  onAgir: (acao: AcaoDoGmail) => void;
  onMover: (pasta: { id: string; nome: string }) => Promise<boolean>;
}) {
  const guardados = emails.some((e) => e.is_trashed || e.is_spam);
  const algumNovo = emails.some((e) => !e.is_read);
  return (
    <>
      {acoesPara(emails).map((acao) => (
        <BotaoComDica key={acao} aria-label={BOTOES[acao]!.rotulo} icone={BOTOES[acao]!.icone} onClick={() => onAgir(acao)} />
      ))}
      {!guardados && <>
        <MoverParaPasta onMover={onMover} gatilho={<BotaoDeIcone aria-label="Mover para pasta" title="Mover para pasta" icone={<FolderInput aria-hidden="true" />} />} />
        <BotaoComDica aria-label={algumNovo ? "Marcar como lido" : "Marcar como não lido"} icone={algumNovo ? MailOpen : MailUnread} onClick={() => onAgir(algumNovo ? "ler" : "nao_ler")} />
      </>}
    </>
  );
}
