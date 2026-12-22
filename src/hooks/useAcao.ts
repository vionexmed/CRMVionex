import { useCallback } from "react";
import { avisar, type AcaoDoAviso } from "@/components/padrao/avisar";
import { useToast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";

export type TextosDaAcao = {
  ok?: string;
  detalhe?: string;
  erro: string;
  /** Volta ao que era. O aviso ganha o botão "Desfazer". */
  desfazer?: () => Promise<unknown>;
  /** Outra ação no aviso, como abrir o que acabou de ser criado. */
  acao?: AcaoDoAviso;
};

/**
 * Executa uma ação e conta o que aconteceu: aviso de sucesso só quando deu certo, o
 * motivo quando não deu. Devolve `true`/`false` para a tela decidir se fecha o diálogo
 * e limpa o formulário -- numa falha, o que a pessoa digitou tem que continuar lá.
 */
export function useAcao() {
  const { toast } = useToast();
  return useCallback(
    async (acao: () => Promise<unknown>, textos: TextosDaAcao): Promise<boolean> => {
      const falhou = (titulo: string, e: unknown) => toast({ title: titulo, description: mensagemErro(e), variant: "destructive" });
      try {
        await acao();
      } catch (e) {
        falhou(textos.erro, e);
        return false;
      }
      const { desfazer } = textos;
      if (textos.ok) avisar({
        titulo: textos.ok,
        detalhe: textos.detalhe,
        acao: desfazer
          ? { rotulo: "Desfazer", aoClicar: () => void desfazer().then(() => avisar({ titulo: "Desfeito" }), (e: unknown) => falhou("Não foi possível desfazer", e)) }
          : textos.acao,
      });
      return true;
    },
    [toast],
  );
}
