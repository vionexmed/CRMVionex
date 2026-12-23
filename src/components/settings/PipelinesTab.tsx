import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, X } from "@/components/icones";
import { COR_PADRAO_DE_ETAPA, LinhaDeEtapa } from "@/components/crm/LinhaDeEtapa";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { ConfirmarExclusao } from "@/components/padrao/ConfirmarExclusao";
import { useAcao } from "@/hooks/useAcao";
import { gravar } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

type Funil = Database["public"]["Tables"]["pipelines"]["Row"];
type Etapa = Database["public"]["Tables"]["pipeline_stages"]["Row"];
type Motivo = Database["public"]["Tables"]["loss_reasons"]["Row"];
type MudancaDeEtapa = Partial<{ name: string; win_probability: number }>;
const VAZIO = { pipelines: [] as Funil[], stages: [] as Etapa[], lossReasons: [] as Motivo[] };

/** O que está para ser apagado, com o que já se sabe que impede. */
type Exclusao = { tipo: "funil" | "etapa" | "motivo"; id: string; nome: string; impedimento: string | null };

export function PipelinesTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const [escolhido, setSelectedPipeline] = useState("");
  const [newPipelineName, setNewPipelineName] = useState("");
  const [newStageName, setNewStageName] = useState("");
  const [newStageProb, setNewStageProb] = useState("");
  const [newLossReason, setNewLossReason] = useState("");
  const [excluindo, setExcluindo] = useState<Exclusao | null>(null);

  // Edições ainda não gravadas, por id de etapa. Sem isto, cada tecla digitada
  // no nome seria um UPDATE.
  const [rascunho, setRascunho] = useState<Record<string, MudancaDeEtapa>>({});

  const chave = ["pipelines", orgId, "edicao"] as const;
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: chave,
    enabled: !!orgId,
    // Falha de leitura não é "nenhum funil": a tela oferecia criar o primeiro a quem já tinha três.
    queryFn: async () => {
      const [funis, etapas, motivos] = await Promise.all([
        supabase.from("pipelines").select("*").eq("org_id", orgId!).order("created_at").throwOnError(),
        supabase.from("pipeline_stages").select("*").eq("org_id", orgId!).order("order").throwOnError(),
        supabase.from("loss_reasons").select("*").eq("org_id", orgId!).order("label").throwOnError(),
      ]);
      return { pipelines: (funis.data ?? []) as Funil[], stages: (etapas.data ?? []) as Etapa[], lossReasons: (motivos.data ?? []) as Motivo[] };
    },
  });
  const { pipelines, stages, lossReasons } = data ?? VAZIO;
  // O escolhido pode ter sido excluído: vale o primeiro.
  const selectedPipeline = pipelines.some((f) => f.id === escolhido) ? escolhido : pipelines[0]?.id ?? "";

  /**
   * Relê a tela E derruba o cache das outras: sem isso, o Pipeline e o diálogo de perda
   * continuavam com os funis e motivos de antes até recarregar.
   */
  const atualizar = async () => {
    await Promise.all(["pipelines", "pipeline_stages", "loss-reasons"].map((assunto) => cache.invalidateQueries({ queryKey: [assunto] })));
  };

  const createPipeline = async () => {
    const nome = newPipelineName.trim();
    if (!orgId || !nome) return;
    const ok = await agir(async () => {
      const criado = await gravar(
        supabase.from("pipelines").insert({ org_id: orgId, name: nome, is_default: pipelines.length === 0 }).select().single(),
      );
      if (criado) setSelectedPipeline(criado.id);
    }, { ok: "Funil criado", detalhe: "Agora acrescente as etapas.", erro: "Não foi possível criar o funil" });
    if (ok) setNewPipelineName("");
    await atualizar();
  };

  const addStage = async () => {
    const nome = newStageName.trim();
    if (!orgId || !selectedPipeline || !nome) return;
    const maxOrder = stages.filter((s) => s.pipeline_id === selectedPipeline).reduce((max, s) => Math.max(max, s.order), -1);
    const ok = await agir(() => gravar(supabase.from("pipeline_stages").insert({
      org_id: orgId, pipeline_id: selectedPipeline, name: nome,
      order: maxOrder + 1, color: COR_PADRAO_DE_ETAPA,
      win_probability: Math.max(0, Math.min(100, parseFloat(newStageProb) || 0)),
    })), { ok: "Etapa adicionada", erro: "Não foi possível adicionar a etapa" });
    if (ok) { setNewStageName(""); setNewStageProb(""); }
    await atualizar();
  };

  /**
   * Renomear e mudar a probabilidade -- que esta tela NÃO permitia.
   * Só mostrava o valor e um botão de apagar; para corrigir um nome, era
   * preciso apagar a etapa e criar de novo, perdendo os negócios nela.
   *
   * Grava no `blur`, não a cada tecla: um `update` por caractere digitado é
   * uma consulta por caractere.
   */
  const salvarEtapa = async (id: string, mudanca: MudancaDeEtapa) => {
    // Nome vazio volta ao que era: etapa sem nome vira coluna sem título no quadro.
    const { name, ...resto } = mudanca;
    const patch: MudancaDeEtapa = name === undefined ? resto : name.trim() ? { ...resto, name: name.trim() } : resto;
    if (Object.keys(patch).length > 0) {
      await agir(() => gravar(supabase.from("pipeline_stages").update(patch).eq("id", id)),
        { erro: "Não foi possível salvar a etapa" });
    }
    await atualizar();
    // Só descarta o que foi gravado: quem já está digitando no campo ao lado criou um
    // rascunho novo, e ele não pode sumir quando esta gravação volta.
    setRascunho((r) => {
      if (r[id] !== mudanca) return r;
      const { [id]: _, ...outras } = r;
      return outras;
    });
  };

  const moveStage = async (stageId: string, direction: "up" | "down") => {
    const lista = pipelineStages;
    const de = lista.findIndex((s) => s.id === stageId);
    const para = direction === "up" ? de - 1 : de + 1;
    if (de < 0 || para < 0 || para >= lista.length) return;
    const nova = [...lista];
    [nova[de], nova[para]] = [nova[para], nova[de]];
    // Regrava pela POSIÇÃO: trocar os dois valores de `order` não fazia nada quando as
    // duas etapas tinham o mesmo número, o que acontece em funil importado.
    const mudaram = nova.map((s, i) => ({ s, i })).filter(({ s, i }) => s.order !== i);
    cache.setQueryData<typeof data>(chave, (d) => d && ({ ...d, stages: d.stages.map((s) => {
      const i = nova.findIndex((n) => n.id === s.id);
      return i < 0 ? s : { ...s, order: i };
    }) }));
    await agir(() => Promise.all(mudaram.map(({ s, i }) =>
      gravar(supabase.from("pipeline_stages").update({ order: i }).eq("id", s.id)))),
    { erro: "Não foi possível mudar a ordem" });
    await atualizar();
  };

  const addLossReason = async () => {
    const motivo = newLossReason.trim();
    if (!orgId || !motivo) return;
    const ok = await agir(() => gravar(supabase.from("loss_reasons").insert({ org_id: orgId, label: motivo })),
      { ok: "Motivo adicionado", erro: "Não foi possível adicionar o motivo" });
    if (ok) setNewLossReason("");
    await atualizar();
  };

  /**
   * Conta os negócios ANTES de perguntar. `deals.stage_id` não tem `ON DELETE`, então o
   * banco recusa -- e a tela dizia "Etapa excluída" mesmo assim, porque ninguém lia o erro.
   */
  const pedirExclusao = async (tipo: "funil" | "etapa", id: string, nome: string) => {
    const { count, error } = await supabase.from("deals").select("id", { count: "exact", head: true })
      .match(tipo === "funil" ? { pipeline_id: id } : { stage_id: id });
    const n = count ?? 0;
    setExcluindo({
      tipo, id, nome,
      impedimento: error
        ? "Não foi possível conferir se há negócios vinculados. Tente de novo."
        : n > 0
          ? `Há ${n} ${pluralizar(n, "negócio")} ${tipo === "funil" ? "neste funil" : "nesta etapa"}, contando ganhos e perdidos. Mova-os antes de excluir.`
          : null,
    });
  };

  const confirmarExclusao = async () => {
    if (!excluindo) return;
    const { tipo, id } = excluindo;
    await agir(async () => {
      if (tipo === "funil") {
        await gravar(supabase.from("pipeline_stages").delete().eq("pipeline_id", id));
        await gravar(supabase.from("pipelines").delete().eq("id", id));
      } else if (tipo === "etapa") {
        await gravar(supabase.from("pipeline_stages").delete().eq("id", id));
      } else {
        await gravar(supabase.from("loss_reasons").delete().eq("id", id));
      }
    }, {
      ok: tipo === "funil" ? "Funil excluído" : tipo === "etapa" ? "Etapa excluída" : "Motivo excluído",
      erro: "Não foi possível excluir",
    });
    setExcluindo(null);
    await atualizar();
  };

  const pipelineStages = stages.filter((s) => s.pipeline_id === selectedPipeline).sort((a, b) => a.order - b.order);
  const funilAtual = pipelines.find((p) => p.id === selectedPipeline);
  const aoTeclarEnter = (acao: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter") { e.preventDefault(); acao(); }
  };

  if (isError) return <ErrorState titulo="Não foi possível carregar os funis" onTentarNovamente={() => void refetch()} />;
  if (isPending) return <LoadingState linhas={5} />;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Funis</CardTitle>
          <CardDescription>Escolha um funil para editar as etapas ou crie outro</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {pipelines.length > 0 && (
            <div className="flex gap-2">
              <Select value={selectedPipeline} onValueChange={setSelectedPipeline}>
                <SelectTrigger aria-label="Funil"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {pipelines.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {funilAtual && (
                <Button variant="outline" onClick={() => void pedirExclusao("funil", funilAtual.id, funilAtual.name)}>
                  <Trash2 aria-hidden="true" />Excluir
                </Button>
              )}
            </div>
          )}
          <div className="flex gap-2">
            <Input placeholder="Nome do novo funil" aria-label="Nome do novo funil" value={newPipelineName}
              onChange={(e) => setNewPipelineName(e.target.value)} onKeyDown={aoTeclarEnter(createPipeline)} />
            <Button variant="outline" onClick={createPipeline} disabled={!newPipelineName.trim()}>
              <Plus aria-hidden="true" />Criar
            </Button>
          </div>
        </CardContent>
      </Card>

      {funilAtual && (
        <Card>
          <CardHeader>
            <CardTitle data-traco>Etapas de {funilAtual.name}</CardTitle>
            {/* Dizia "Arraste para reordenar" e não havia arraste nenhum. */}
            <CardDescription>Nome e chance de ganho de cada etapa. A cor acompanha a posição; use as setas para reordenar.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              {pipelineStages.map((s, i) => (
                <LinhaDeEtapa
                  key={s.id}
                  etapa={{
                    id: s.id,
                    name: rascunho[s.id]?.name ?? s.name,
                    win_probability: rascunho[s.id]?.win_probability ?? (Number(s.win_probability) || 0),
                  }}
                  indice={i}
                  total={pipelineStages.length}
                  // O rascunho existe para que digitar não dispare um `update`
                  // por caractere. A gravação acontece ao sair do campo.
                  onChange={(mudanca) =>
                    setRascunho((r) => ({ ...r, [s.id]: { ...r[s.id], ...mudanca } }))
                  }
                  onSalvar={() => { if (rascunho[s.id]) void salvarEtapa(s.id, rascunho[s.id]); }}
                  onRemover={() => void pedirExclusao("etapa", s.id, s.name)}
                  onMover={(direcao) => void moveStage(s.id, direcao === "cima" ? "up" : "down")}
                />
              ))}
              {pipelineStages.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">Este funil ainda não tem etapas.</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Input placeholder="Nome da nova etapa" aria-label="Nome da nova etapa" value={newStageName}
                onChange={(e) => setNewStageName(e.target.value)} onKeyDown={aoTeclarEnter(addStage)} className="min-w-40 flex-1" />
              <Input type="number" placeholder="0%" aria-label="Chance de ganho da nova etapa, em porcento" value={newStageProb}
                onChange={(e) => setNewStageProb(e.target.value)} onKeyDown={aoTeclarEnter(addStage)} className="w-20" min="0" max="100" />
              <Button variant="outline" onClick={addStage} disabled={!newStageName.trim()}>
                <Plus aria-hidden="true" />Adicionar
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Motivos de perda</CardTitle>
          <CardDescription>O que aparece para escolher quando um negócio é marcado como perdido</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input placeholder="Ex.: preço alto" aria-label="Novo motivo de perda" value={newLossReason}
              onChange={(e) => setNewLossReason(e.target.value)} onKeyDown={aoTeclarEnter(addLossReason)} className="flex-1" />
            <Button variant="outline" onClick={addLossReason} disabled={!newLossReason.trim()}>
              <Plus aria-hidden="true" />Adicionar
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {lossReasons.map((lr) => (
              <Badge key={lr.id} variant="secondary" className="gap-1 pr-1">
                {lr.label}
                <button type="button" aria-label={`Excluir o motivo ${lr.label}`}
                  onClick={() => setExcluindo({ tipo: "motivo", id: lr.id, nome: lr.label, impedimento: null })}
                  className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-pressionado hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <X aria-hidden="true" className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <ConfirmarExclusao
        aberto={!!excluindo}
        titulo={excluindo ? `Excluir ${excluindo.tipo === "funil" ? "o funil" : excluindo.tipo === "etapa" ? "a etapa" : "o motivo"} “${excluindo.nome}”?` : ""}
        impedimento={excluindo?.impedimento}
        onConfirmar={confirmarExclusao}
        onFechar={() => setExcluindo(null)}
      >
        {excluindo?.tipo === "funil"
          ? "As etapas dele são excluídas junto. Não dá para desfazer."
          : excluindo?.tipo === "etapa"
            ? "Nenhum negócio está nela. Não dá para desfazer."
            : "Negócios já perdidos por este motivo ficam sem motivo registrado. Não dá para desfazer."}
      </ConfirmarExclusao>
    </>
  );
}
