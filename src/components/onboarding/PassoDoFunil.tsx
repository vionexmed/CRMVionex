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

/** Um ponto de partida por jeito de vender, e não por ramo: tudo se edita depois. */
const MODELOS = [
  { rotulo: "Venda simples", nome: "Vendas", etapas: [["Novo", 10], ["Contato feito", 30], ["Proposta", 60], ["Fechamento", 90]] },
  { rotulo: "Venda consultiva", nome: "Vendas", etapas: [["Lead", 10], ["Qualificação", 25], ["Apresentação", 40], ["Proposta", 55], ["Negociação", 75], ["Fechamento", 90]] },
  { rotulo: "Serviços e projetos", nome: "Projetos", etapas: [["Pedido", 10], ["Diagnóstico", 30], ["Orçamento", 55], ["Aprovação", 80]] },
  { rotulo: "Assinaturas e software", nome: "Assinaturas", etapas: [["Lead", 10], ["Demonstração", 30], ["Teste", 50], ["Proposta", 70], ["Contrato", 90]] },
  { rotulo: "Imóveis e veículos", nome: "Vendas", etapas: [["Interesse", 10], ["Visita", 35], ["Proposta", 60], ["Documentação", 85]] },
  { rotulo: "Agendamento e consulta", nome: "Atendimentos", etapas: [["Contato", 10], ["Agendado", 40], ["Compareceu", 65], ["Orçamento", 80]] },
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
        opcoes={MODELOS.map((m, i) => ({ valor: String(i), rotulo: m.rotulo, descricao: m.etapas.map(([nome]) => nome).join(", ") }))}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onVoltar} disabled={ocupado}>Voltar</Button>
        <Button onClick={() => void criar()} disabled={ocupado}>{ocupado ? "Criando…" : "Criar funil"}</Button>
      </DialogFooter>
    </div>
  );
}
