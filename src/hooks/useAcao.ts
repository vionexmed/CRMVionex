import { useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";

/**
 * Executa uma ação e conta o que aconteceu: aviso de sucesso só quando deu certo, o
 * motivo quando não deu. Devolve `true`/`false` para a tela decidir se fecha o diálogo
 * e limpa o formulário -- numa falha, o que a pessoa digitou tem que continuar lá.
 */
export function useAcao() {
  const { toast } = useToast();
  return useCallback(
    async (acao: () => Promise<unknown>, textos: { ok?: string; detalhe?: string; erro: string }): Promise<boolean> => {
      try {
        await acao();
      } catch (e) {
        toast({ title: textos.erro, description: mensagemErro(e), variant: "destructive" });
        return false;
      }
      if (textos.ok) toast({ title: textos.ok, description: textos.detalhe });
      return true;
    },
    [toast],
  );
}
