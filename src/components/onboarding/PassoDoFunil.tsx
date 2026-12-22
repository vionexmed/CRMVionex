import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { COR_PADRAO_DE_ETAPA } from "@/components/crm/LinhaDeEtapa";
import { EscolhaEmCartoes } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";

const MODELOS = [
  { nome: "Venda consultiva", etapas: [["Lead", 10], ["Qualificação", 25], ["Demonstração", 40], ["Proposta", 55], ["Negociação", 75], ["Fechamento", 90]] },
  { nome: "Venda simples", etapas: [["Prospecção", 10], ["Contato feito", 30], ["Proposta", 60], ["Fechamento", 90]] },
] as const;

export function PassoDoFunil({ onVoltar, onSeguir }: { onVoltar: () => void; onSeguir: () => void }) {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  const agir = useAcao();
  const [escolhido, setEscolhido] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const criar = async () => {
    if (!orgId || ocupado) return;
    setOcupado(true);
    const modelo = MODELOS[escolhido];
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
    }, { erro: "Não foi possível criar o funil" });
    setOcupado(false);
    for (const chave of ["pipelines", "pipeline_stages"]) void cache.invalidateQueries({ queryKey: [chave] });
    if (ok) onSeguir();
  };

  return (
    <div className="space-y-4">
      <EscolhaEmCartoes
        rotulo="Modelo do funil" valor={String(escolhido)} onChange={(v) => setEscolhido(Number(v))}
        opcoes={MODELOS.map((m, i) => ({ valor: String(i), rotulo: m.nome, descricao: m.etapas.map(([nome]) => nome).join(", ") }))}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onVoltar} disabled={ocupado}>Voltar</Button>
        <Button onClick={() => void criar()} disabled={ocupado}>{ocupado ? "Criando…" : "Criar funil"}</Button>
      </DialogFooter>
    </div>
  );
}
