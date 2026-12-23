import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Receipt, Trash2, Trophy, UserPlus, Clock, type TipoIcone } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem, BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAutomacoes, useSalvarAutomacao } from "@/hooks/queries/useAutomacoes";
import { useAcao } from "@/hooks/useAcao";
import { lerAjustes, type AjustesDaAutomacao, type ChaveDaAutomacao } from "@/lib/automacoes-prontas";
import { formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";

type Editor<C extends ChaveDaAutomacao> = (p: { valor: AjustesDaAutomacao[C]; mudar: (v: Partial<AjustesDaAutomacao[C]>) => void }) => ReactNode;

/** Guarda o texto enquanto se digita: corrigir a cada tecla impedia apagar o "7" para escrever "12". */
function Numero({ valor, mudar, min, max, ...resto }: { valor: number; mudar: (v: number) => void; min: number; max: number; id?: string; className?: string; "aria-label"?: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <Input {...resto} type="number" inputMode="numeric" min={min} max={max} value={texto ?? valor}
      onChange={(e) => {
        setTexto(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value && Number.isInteger(n) && n >= min && n <= max) mudar(n);
      }}
      onBlur={() => setTexto(null)} />
  );
}

const PRAZOS: [number, string][] = [[1, "1 hora"], [2, "2 horas"], [4, "4 horas"], [24, "1 dia"], [48, "2 dias"], [72, "3 dias"]];

const LeadNovo: Editor<"lead_novo"> = ({ valor, mudar }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo rotulo="Tag" ajuda="Vazio: não põe tag nenhuma."><Input value={valor.tag} maxLength={40} onChange={(e) => mudar({ tag: e.target.value })} /></Campo>
      <Campo rotulo="Prazo da tarefa">
        {(p) => (
          <Select value={String(valor.prazo_horas)} onValueChange={(v) => mudar({ prazo_horas: Number(v) })} disabled={!valor.criar_tarefa}>
            <SelectTrigger {...p}><SelectValue /></SelectTrigger>
            <SelectContent>{PRAZOS.map(([h, r]) => <SelectItem key={h} value={String(h)}>{r}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </Campo>
    </div>
    <Campo rotulo="Tarefa" ajuda="O nome da pessoa entra no fim. Vai para o responsável pelo lead.">
      <Input value={valor.tarefa} maxLength={120} disabled={!valor.criar_tarefa} onChange={(e) => mudar({ tarefa: e.target.value })} />
    </Campo>
    <Marcar valor={valor.criar_tarefa} mudar={(criar_tarefa) => mudar({ criar_tarefa })}>Criar a tarefa de primeiro contato</Marcar>
    <Marcar valor={valor.tirar_tag} mudar={(tirar_tag) => mudar({ tirar_tag })}>Tirar a tag quando alguém falar com a pessoa</Marcar>
  </>
);

const NegocioParado: Editor<"negocio_parado"> = ({ valor, mudar }) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <Campo rotulo="Dias sem contato"><Numero min={1} max={365} valor={valor.dias} mudar={(dias) => mudar({ dias })} /></Campo>
      <Campo rotulo="Máximo em aberto por pessoa" ajuda="As maiores vendas entram primeiro.">
        <Numero min={1} max={50} valor={valor.por_pessoa} mudar={(por_pessoa) => mudar({ por_pessoa })} />
      </Campo>
    </div>
    <Campo rotulo="Tarefa" ajuda="O nome do negócio entra no fim."><Input value={valor.tarefa} maxLength={120} onChange={(e) => mudar({ tarefa: e.target.value })} /></Campo>
  </>
);

const NegocioGanho: Editor<"negocio_ganho"> = ({ valor: { tarefas }, mudar }) => {
  const trocar = (i: number, t: Partial<(typeof tarefas)[number]>) => mudar({ tarefas: tarefas.map((x, j) => (j === i ? { ...x, ...t } : x)) });
  return (
    <>
      <ul className="space-y-2">
        {tarefas.map((t, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2">
            <Input aria-label={`Tarefa ${i + 1}`} value={t.titulo} maxLength={120} placeholder="O que fazer" className="min-w-0 flex-1 max-sm:basis-full" onChange={(e) => trocar(i, { titulo: e.target.value })} />
            <Numero aria-label={`Dias até a tarefa ${i + 1}`} min={0} max={730} valor={t.dias} className="w-20" mudar={(dias) => trocar(i, { dias })} />
            <span className="w-20 text-sm text-muted-foreground max-sm:flex-1">{pluralizar(t.dias, "dia")} depois</span>
            <BotaoDeIcone aria-label={`Tirar a tarefa ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ tarefas: tarefas.filter((_, j) => j !== i) })} />
          </li>
        ))}
      </ul>
      {tarefas.length < 10 && (
        <Button type="button" variant="outline" size="sm" onClick={() => mudar({ tarefas: [...tarefas, { titulo: "", dias: 7 }] })}><Plus aria-hidden="true" />Outra tarefa</Button>
      )}
    </>
  );
};

const OrcamentoAprovado: Editor<"orcamento_aprovado"> = ({ valor, mudar }) => (
  <Marcar valor={valor.usar_total} mudar={(usar_total) => mudar({ usar_total })}>Colocar no negócio o valor que o cliente aprovou</Marcar>
);

type Definicao = { chave: ChaveDaAutomacao; icone: TipoIcone; titulo: string; descricao: string; quando?: string; Editor: Editor<never> };
const AUTOMACOES: Definicao[] = [
  { chave: "lead_novo", icone: UserPlus, titulo: "Lead novo", Editor: LeadNovo as Editor<never>,
    descricao: "Chegou pelo site, WhatsApp, Instagram ou cadastro: ganha a tag e uma tarefa de primeiro contato. Planilha importada não conta." },
  { chave: "negocio_parado", icone: Clock, titulo: "Negócio parado", Editor: NegocioParado as Editor<never>, quando: "Confere de segunda a sexta, às 7h.",
    descricao: "Sem conversa há dias e sem nada marcado: cria uma tarefa para o responsável retomar." },
  { chave: "negocio_ganho", icone: Trophy, titulo: "Negócio ganho", Editor: NegocioGanho as Editor<never>,
    descricao: "Fechou a venda: cria as tarefas de pós-venda. Se a venda for desfeita, elas saem junto." },
  { chave: "orcamento_aprovado", icone: Receipt, titulo: "Orçamento aprovado", Editor: OrcamentoAprovado as Editor<never>,
    descricao: "O cliente aprovou o orçamento: o negócio ligado a ele passa para ganho." },
];

export function AutomacoesTab() {
  const { data, isPending, isError, refetch } = useAutomacoes();
  if (isError) return <ErrorState titulo="Não foi possível carregar as automações" onTentarNovamente={() => void refetch()} />;
  if (isPending) return <LoadingState linhas={4} />;
  return <>{AUTOMACOES.map((a) => <Automacao key={a.chave} def={a} gravada={data.find((g) => g.chave === a.chave)} />)}</>;
}

function Automacao({ def, gravada }: { def: Definicao; gravada: NonNullable<ReturnType<typeof useAutomacoes>["data"]>[number] | undefined }) {
  const agir = useAcao();
  const salvar = useSalvarAutomacao();
  const id = useId();
  const salvos = lerAjustes(def.chave, gravada?.ajustes);
  /** Só o que foi mexido e ainda não foi salvo. */
  const [mexido, setMexido] = useState<Partial<typeof salvos> | null>(null);
  const valor = { ...salvos, ...mexido };
  const ligada = gravada?.ligada ?? false;
  const mudou = JSON.stringify(valor) !== JSON.stringify(salvos);

  const alternar = (v: boolean) => {
    void agir(() => salvar.mutateAsync({ chave: def.chave, ligada: v, ajustes: salvos }),
      { ok: `${def.titulo}: automação ${v ? "ligada" : "desligada"}`, erro: "Não foi possível mudar a automação" });
  };
  const gravar = async (e: FormEvent) => {
    e.preventDefault();
    if (await agir(() => salvar.mutateAsync({ chave: def.chave, ligada, ajustes: valor }), { ok: "Automação atualizada", erro: "Não foi possível salvar" })) setMexido(null);
  };

  return (
    <Card>
      <CardContent className="space-y-4 pt-[var(--respiro)]">
        <div className="flex items-start gap-3">
          <def.icone aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1">
            <h2 id={id} className="vx-titulo-item">{def.titulo}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{def.descricao}</p>
            {ligada && (gravada?.execucoes || def.quando) && (
              <p className="mt-1 text-xs text-muted-foreground">
                {[def.quando, gravada?.execucoes ? `Rodou ${formatarNumero(gravada.execucoes)} ${pluralizar(gravada.execucoes, "vez", "vezes")}, a última ${formatarTempoRelativo(gravada.ultima_em)}.` : null].filter(Boolean).join(" ")}
              </p>
            )}
          </div>
          <Switch checked={ligada} disabled={salvar.isPending} onCheckedChange={alternar} aria-labelledby={id} className="mt-0.5 shrink-0" />
        </div>
        {ligada && gravada?.ultimo_erro && <BarraDeMensagem tom="perigo">A última vez falhou: {gravada.ultimo_erro}</BarraDeMensagem>}
        {ligada && (
          <form onSubmit={gravar} className="space-y-4 border-t border-border pt-4">
            {def.Editor({ valor: valor as never, mudar: (v: object) => setMexido((m) => ({ ...m, ...v })) })}
            {mudou && (
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setMexido(null)}>Cancelar</Button>
                <Button type="submit" disabled={salvar.isPending}>Salvar</Button>
              </div>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function Marcar({ valor, mudar, children }: { valor: boolean; mudar: (v: boolean) => void; children: ReactNode }) {
  return <label className="flex items-center gap-2 text-sm"><Checkbox checked={valor} onCheckedChange={(v) => mudar(v === true)} />{children}</label>;
}
