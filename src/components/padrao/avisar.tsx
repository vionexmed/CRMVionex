import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/use-toast";

/** O que dá para fazer a partir do aviso: abrir o que foi criado, desfazer o que mudou. */
export type AcaoDoAviso = { rotulo: string; aoClicar: () => void };

/** Um aviso com ação fica mais tempo: quem errou o clique precisa ler antes de desfazer. */
const DURACAO_COM_ACAO = 9000;

/** O aviso de que algo deu certo. As falhas saem de `useAcao` e de `mensagemErro`. */
export function avisar({ titulo, detalhe, acao }: { titulo: string; detalhe?: string; acao?: AcaoDoAviso }) {
  toast({
    title: titulo,
    description: detalhe,
    ...(acao ? {
      duration: DURACAO_COM_ACAO,
      action: <ToastAction altText={acao.rotulo} onClick={acao.aoClicar}>{acao.rotulo}</ToastAction>,
    } : {}),
  });
}
