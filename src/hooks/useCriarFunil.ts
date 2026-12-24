import { useQueryClient } from "@tanstack/react-query";
import { COR_PADRAO_DE_ETAPA } from "@/components/crm/LinhaDeEtapa";
import { funilDe } from "@/components/onboarding/funis";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import type { FunilSugerido } from "@/lib/perfil-da-empresa";

/** Cria o primeiro funil da empresa com as etapas do modelo. Devolve se deu certo. */
export function useCriarFunil() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  const agir = useAcao();
  return async (id: FunilSugerido) => {
    if (!orgId) return false;
    const modelo = funilDe(id);
    const ok = await agir(async () => {
      const funil = await gravar(supabase.from("pipelines").insert({ org_id: orgId, name: modelo.nome, is_default: true }).select("id").single());
      if (!funil) throw { message: "O funil não foi criado." };
      try {
        await gravar(supabase.from("pipeline_stages").insert(modelo.etapas.map(([name, win_probability], order) => ({
          org_id: orgId, pipeline_id: funil.id, name, order, win_probability, color: COR_PADRAO_DE_ETAPA,
        }))));
      } catch (e) {
        // Funil sem etapa conta como pronto na próxima abertura, e o quadro abriria vazio.
        await supabase.from("pipelines").delete().eq("id", funil.id);
        throw e;
      }
    }, { erro: "Não deu para criar o funil" });
    for (const chave of ["pipelines", "pipeline_stages"]) void cache.invalidateQueries({ queryKey: [chave] });
    return ok;
  };
}
