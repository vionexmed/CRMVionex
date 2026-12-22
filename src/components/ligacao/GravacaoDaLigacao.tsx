import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Loader2, Play, Plus, Sparkles } from "@/components/icones";
import { relogio } from "@/components/ligacao/telefone";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateActivity } from "@/hooks/queries/useActivities";
import { ligacoesKey, trabalhando, useLigacoesDoContato, useTelefone, type Fala, type ResumoDaLigacao } from "@/hooks/queries/useLigacoes";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Activity } from "@/lib/api/activities";
import { chamarFuncao } from "@/lib/api/funcoes";
import { pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";

const FAZENDO: Record<string, string> = { gravando: "Guardando o áudio…", transcrevendo: "Transcrevendo a conversa…", resumindo: "Resumindo a conversa…" };

/** Às 9h do dia combinado; o que cai no fim de semana fica para segunda. */
function prazoDaTarefa(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  if (dias > 0) d.setHours(9, 0, 0, 0); else d.setHours(18, 0, 0, 0);
  return d.toISOString();
}

/** O que a ligação deixou: resumo, próxima tarefa, áudio e transcrição, debaixo da linha do histórico. */
export function GravacaoDaLigacao({ atividade, historico }: { atividade: Activity; historico: Activity[] }) {
  const feitaPeloCrm = atividade.automacao === "ligacao";
  const { data } = useLigacoesDoContato(atividade.contact_id, feitaPeloCrm);
  const { data: conta } = useTelefone();
  const { orgId } = useOrg();
  const { user } = useAuth();
  const cache = useQueryClient();
  const agir = useAcao();
  const { mutateAsync: criar, isPending } = useCreateActivity();
  const [audio, setAudio] = useState<string | null>(null);
  const [aberta, setAberta] = useState(false);
  const [pedindo, setPedindo] = useState(false);

  const l = data?.find((x) => x.activity_id === atividade.id);
  if (!l) return null;
  const resumo = l.resumo as ResumoDaLigacao | null;
  const falas = (l.transcricao ?? []) as Fala[];
  const tarefa = resumo?.proxima_tarefa;
  const jaCriada = !!tarefa && historico.some((a) => a.type === "task" && a.title === tarefa.titulo);
  const andando = trabalhando(l);
  const falta = !!l.gravacao && !andando && (l.etapa !== "pronta" || (!l.transcricao && !!conta?.transcreve));

  const ouvir = () => agir(async () => {
    const { data: d, error } = await supabase.storage.from("ligacoes").createSignedUrl(l.gravacao!, 3600);
    if (error) throw error;
    setAudio(d.signedUrl);
  }, { erro: "Não foi possível abrir o áudio" });

  const refazer = async () => {
    setPedindo(true);
    await agir(() => chamarFuncao("ligacao", { acao: "transcrever", ligacao: l.id }), { erro: "Não foi possível transcrever" });
    await cache.invalidateQueries({ queryKey: ligacoesKey(orgId!) });
    setPedindo(false);
  };

  const criarTarefa = () => agir(() => criar({
    org_id: orgId!, type: "task", title: tarefa!.titulo, contact_id: atividade.contact_id, deal_id: atividade.deal_id,
    user_id: user?.id, due_date: prazoDaTarefa(tarefa!.em_dias),
  }), { ok: "Tarefa criada", detalhe: tarefa!.titulo, erro: "Não foi possível criar a tarefa" });

  return (
    <div className="mt-2 space-y-2 text-sm">
      {resumo && (
        <div className="space-y-1.5 rounded-md bg-neutral-soft px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Sparkles aria-hidden="true" className="h-3.5 w-3.5" />Resumo da IA</p>
          <p className="break-words">{resumo.resumo}</p>
          {resumo.pontos.length > 0 && <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">{resumo.pontos.map((p, i) => <li key={i} className="break-words">{p}</li>)}</ul>}
          {tarefa && !jaCriada && (
            <Button variant="outline" size="sm" disabled={isPending} onClick={() => void criarTarefa()} className="h-auto min-h-8 max-w-full whitespace-normal py-1 text-left">
              <Plus aria-hidden="true" />{tarefa.titulo}{tarefa.em_dias > 0 && ` · em ${tarefa.em_dias} ${pluralizar(tarefa.em_dias, "dia")}`}
            </Button>
          )}
        </div>
      )}
      {andando && <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />{FAZENDO[l.etapa]}</p>}
      {l.etapa === "falhou" && l.erro && <p className="text-xs text-destructive">{l.erro}</p>}
      <div className="-ml-2 flex flex-wrap items-center gap-1">
        {l.gravacao && !audio && <Button variant="ghost" size="sm" onClick={() => void ouvir()}><Play aria-hidden="true" />Ouvir{l.duracao_s ? ` · ${relogio(l.duracao_s)}` : ""}</Button>}
        {!l.gravacao && !!l.duracao_s && <span className="px-2 text-xs tabular-nums text-muted-foreground">{relogio(l.duracao_s)}</span>}
        {falas.length > 0 && (
          <Button variant="ghost" size="sm" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
            Transcrição<ChevronDown aria-hidden="true" className={cn("transition-transform", aberta && "rotate-180")} />
          </Button>
        )}
        {falta && <Button variant="ghost" size="sm" disabled={pedindo} onClick={() => void refazer()}>{l.etapa === "pronta" ? "Transcrever" : "Tentar de novo"}</Button>}
      </div>
      {audio && <audio controls autoPlay src={audio} aria-label="Gravação da ligação" className="h-10 w-full" />}
      {aberta && (
        <ol className="max-h-72 space-y-2 overflow-y-auto rounded-md border border-border p-3">
          {falas.map((f, i) => (
            <li key={i}>
              <p className="text-xs text-muted-foreground"><span className="font-semibold">{f.quem === "equipe" ? "Equipe" : "Cliente"}</span> <span className="tabular-nums">{relogio(f.inicio)}</span></p>
              <p className="break-words">{f.texto}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
