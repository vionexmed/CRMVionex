import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2 } from "@/components/icones";
import { BarraDeMensagem, BotaoDeIcone, ConfirmarExclusao } from "@/components/padrao";
import { CartaoDeRelatorio, VazioDoBloco } from "@/components/reports/CartaoDeRelatorio";
import {
  downloadCSV, fmt, type ActivityRow, type Company, type Contact, type Deal, type Profile, type Stage,
} from "@/components/reports/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useLossReasons } from "@/hooks/queries/useLossReasons";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { ATIVIDADE_ROTULO, type ActivityType } from "@/lib/atividade-tipos";
import { LIFECYCLE_LABELS, type LifecycleStage } from "@/lib/contact-options";
import { gravar } from "@/lib/erro-supabase";
import { formatarData, pluralizar } from "@/lib/formato";
import { cn, indexarPorId } from "@/lib/utils";

type Dados = "deals" | "contacts" | "activities";
type Valor = string | number | null;
/** `mostrar` é só da tela: no CSV o número vai cru, para a planilha somar. */
type Campo<T> = { chave: string; rotulo: string; ler: (linha: T) => Valor; mostrar?: (v: Valor) => string; numero?: boolean };
type Tabela = { campos: Campo<unknown>[]; linhas: unknown[] };
type Salvo = { id: string; name: string; dados: Dados; campos: string[] };

const NOME_DOS_DADOS: Record<Dados, string> = { deals: "Negócios", contacts: "Contatos", activities: "Atividades" };
const SITUACAO: Record<string, string> = { open: "Em aberto", won: "Ganho", lost: "Perdido" };
const NA_PREVIA = 100;
const dia = (v: string | null) => (v ? formatarData(v) : null);
const reais = (v: Valor) => (v === null ? "—" : fmt(Number(v)));
const porcento = (v: Valor) => (v === null ? "—" : `${v}%`);

/** Relatório salvo mora em `segments`, marcado com `type: "custom_report"`. */
async function buscarSalvos(orgId: string): Promise<Salvo[]> {
  const { data } = await supabase.from("segments").select("id, name, filters").eq("org_id", orgId).order("name").throwOnError();
  return (data ?? []).flatMap((s) => {
    const f = s.filters as { type?: string; entity?: string; fields?: string[] } | null;
    if (f?.type !== "custom_report") return [];
    return [{ id: s.id, name: s.name, dados: (f.entity && f.entity in NOME_DOS_DADOS ? f.entity : "deals") as Dados, campos: f.fields ?? [] }];
  });
}

/** Monta uma tabela própria: escolhe os dados e as colunas, vê a prévia, salva ou exporta. */
export function CustomReportBuilder({ deals, contacts, activities, stages, members, companies, orgId }: {
  deals: Deal[]; contacts: Contact[]; activities: ActivityRow[]; stages: Stage[]; members: Profile[]; companies: Company[]; orgId: string;
}) {
  const agir = useAcao();
  const queryClient = useQueryClient();
  const { data: motivos } = useLossReasons(false);
  const salvos = useQuery({ queryKey: ["relatorios-salvos", orgId], queryFn: () => buscarSalvos(orgId) });

  const [dados, setDados] = useState<Dados>("deals");
  /** `null` é "todos": trocar de Negócios para Contatos começa com tudo marcado. */
  const [escolhidos, setEscolhidos] = useState<string[] | null>(null);
  const [nome, setNome] = useState("");
  const [excluindo, setExcluindo] = useState<Salvo | null>(null);

  const tabela = useMemo<Tabela>(() => {
    const pessoas = indexarPorId(members);
    const etapas = indexarPorId(stages);
    const empresas = indexarPorId(companies);
    const catalogo = indexarPorId(motivos);
    const pessoa = (id: string | null) => { const m = id ? pessoas.get(id) : undefined; return m ? m.name || m.email : null; };
    const montar = <T,>(linhas: T[], campos: Campo<T>[]) => ({ linhas, campos }) as unknown as Tabela;

    if (dados === "deals") return montar<Deal>(deals, [
      { chave: "title", rotulo: "Título", ler: (d) => d.title },
      { chave: "company", rotulo: "Empresa", ler: (d) => (d.company_id && empresas.get(d.company_id)?.name) || null },
      { chave: "value", rotulo: "Valor", ler: (d) => Number(d.value) || 0, mostrar: reais, numero: true },
      { chave: "status", rotulo: "Situação", ler: (d) => SITUACAO[d.status ?? "open"] ?? d.status },
      { chave: "stage", rotulo: "Etapa", ler: (d) => (d.stage_id && etapas.get(d.stage_id)?.name) || null },
      { chave: "owner", rotulo: "Responsável", ler: (d) => pessoa(d.owner_id) },
      { chave: "probability", rotulo: "Chance", ler: (d) => d.probability, mostrar: porcento, numero: true },
      { chave: "close_date", rotulo: "Fechamento", ler: (d) => dia(d.close_date) },
      { chave: "loss_reason", rotulo: "Motivo da perda",
        ler: (d) => (d.status === "lost" ? (d.loss_reason_id && catalogo.get(d.loss_reason_id)?.label) || d.loss_reason || "Não informado" : null) },
      { chave: "created_at", rotulo: "Criado em", ler: (d) => dia(d.created_at) },
    ]);
    if (dados === "contacts") return montar<Contact>(contacts, [
      { chave: "name", rotulo: "Nome", ler: (c) => `${c.first_name} ${c.last_name || ""}`.trim() },
      { chave: "estagio", rotulo: "Ciclo de vida", ler: (c) => LIFECYCLE_LABELS[(c.lifecycle_stage || "lead") as LifecycleStage] },
      { chave: "lead_score", rotulo: "Pontuação", ler: (c) => c.lead_score ?? 0, numero: true },
      { chave: "owner", rotulo: "Responsável", ler: (c) => pessoa(c.owner_id) },
      { chave: "created_at", rotulo: "Criado em", ler: (c) => dia(c.created_at) },
    ]);
    return montar<ActivityRow>(activities, [
      { chave: "title", rotulo: "Título", ler: (a) => a.title },
      { chave: "type", rotulo: "Tipo", ler: (a) => ATIVIDADE_ROTULO[a.type as ActivityType] ?? a.type },
      { chave: "user", rotulo: "Responsável", ler: (a) => pessoa(a.user_id) },
      { chave: "due_date", rotulo: "Prazo", ler: (a) => dia(a.due_date) },
      { chave: "completed", rotulo: "Concluída", ler: (a) => (a.completed_at ? "Sim" : "Não") },
      { chave: "created_at", rotulo: "Criado em", ler: (a) => dia(a.created_at) },
    ]);
  }, [dados, deals, contacts, activities, stages, members, companies, motivos]);

  // Sempre na ordem da lista, e não na dos cliques: a tabela não embaralha ao desmarcar e marcar.
  const colunas = tabela.campos.filter((c) => !escolhidos || escolhidos.includes(c.chave));
  const marcar = (chave: string, sim: boolean) => {
    const atuais = colunas.map((c) => c.chave);
    setEscolhidos(sim ? [...atuais, chave] : atuais.filter((c) => c !== chave));
  };

  const exportar = () => downloadCSV(
    tabela.linhas.map((l) => Object.fromEntries(colunas.map((c) => [c.rotulo, c.ler(l)]))),
    `relatorio-${NOME_DOS_DADOS[dados].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()}`,
  );

  const recarregar = () => queryClient.invalidateQueries({ queryKey: ["relatorios-salvos", orgId] });
  const salvar = useMutation({
    mutationFn: () => agir(() => gravar(supabase.from("segments").insert({
      org_id: orgId, name: nome.trim(), filters: { type: "custom_report", entity: dados, fields: colunas.map((c) => c.chave) },
    })), { ok: "Relatório salvo", erro: "Não foi possível salvar o relatório" }),
    onSuccess: (ok) => { if (ok) { setNome(""); void recarregar(); } },
  });
  const excluir = async () => {
    const alvo = excluindo!;
    if (await agir(() => gravar(supabase.from("segments").delete().eq("id", alvo.id)), { ok: "Relatório excluído", erro: "Não foi possível excluir o relatório" })) {
      setExcluindo(null);
      void recarregar();
    }
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="vx-nao-imprime min-w-0 space-y-4">
        <CartaoDeRelatorio titulo="Montar relatório">
          <div className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="relatorio-dados">Dados</Label>
              <Select value={dados} onValueChange={(v) => { setDados(v as Dados); setEscolhidos(null); }}>
                <SelectTrigger id="relatorio-dados" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(NOME_DOS_DADOS).map(([v, rotulo]) => <SelectItem key={v} value={v}>{rotulo}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <fieldset>
              <legend className="mb-1 text-sm">Colunas</legend>
              {tabela.campos.map((c) => (
                <label key={c.chave} className="flex min-h-8 cursor-pointer items-center gap-2 text-sm">
                  <Checkbox checked={colunas.includes(c)} onCheckedChange={(v) => marcar(c.chave, v === true)} />{c.rotulo}
                </label>
              ))}
            </fieldset>

            <form className="space-y-1.5 border-t border-border pt-4" onSubmit={(e) => { e.preventDefault(); if (nome.trim() && !salvar.isPending) salvar.mutate(); }}>
              <Label htmlFor="relatorio-nome">Salvar este modelo</Label>
              <div className="flex gap-2">
                <Input id="relatorio-nome" placeholder="Nome do relatório" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />
                <Button type="submit" variant="outline" disabled={!nome.trim() || colunas.length === 0 || salvar.isPending}>Salvar</Button>
              </div>
            </form>
          </div>
        </CartaoDeRelatorio>

        {salvos.isError && (
          <BarraDeMensagem tom="atencao" acao={<Button variant="ghost" size="sm" onClick={() => void salvos.refetch()}>Tentar de novo</Button>}>
            Não foi possível carregar os relatórios salvos.
          </BarraDeMensagem>
        )}
        {(salvos.data ?? []).length > 0 && (
          <CartaoDeRelatorio titulo="Salvos" rente>
            <ul className="px-[calc(var(--respiro)-0.75rem)] pb-3">
              {salvos.data!.map((r) => (
                <li key={r.id} className="flex items-center rounded-md hover:bg-surface-2">
                  <button type="button" onClick={() => { setDados(r.dados); setEscolhidos(r.campos); }}
                    className="min-w-0 flex-1 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <span className="block truncate text-sm">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">{NOME_DOS_DADOS[r.dados]} · {r.campos.length} {pluralizar(r.campos.length, "coluna")}</span>
                  </button>
                  <BotaoDeIcone aria-label={`Excluir ${r.name}`} icone={<Trash2 aria-hidden="true" />} onClick={() => setExcluindo(r)} />
                </li>
              ))}
            </ul>
          </CartaoDeRelatorio>
        )}
      </div>

      <CartaoDeRelatorio
        className="self-start" rente
        titulo={NOME_DOS_DADOS[dados]}
        descricao={`${tabela.linhas.length} ${pluralizar(tabela.linhas.length, "registro")} no período${tabela.linhas.length > NA_PREVIA ? `, os primeiros ${NA_PREVIA} na prévia` : ""}`}
        acoes={<Button variant="outline" size="sm" className="vx-nao-imprime" onClick={exportar} disabled={tabela.linhas.length === 0 || colunas.length === 0}><Download aria-hidden="true" />Exportar CSV</Button>}
      >
        {colunas.length === 0 ? <VazioDoBloco>Marque ao menos uma coluna.</VazioDoBloco> : (
          <div className="vx-table max-h-[560px] rounded-none border-0 shadow-none">
            <Table containerClassName="overflow-visible">
              <TableHeader>
                <TableRow>{colunas.map((c) => <TableHead key={c.chave} className={cn("sticky top-0 z-10 whitespace-nowrap", c.numero && "text-right")}>{c.rotulo}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {tabela.linhas.length === 0 && <TableRow><TableCell colSpan={colunas.length} className="text-muted-foreground">Nenhum registro no período.</TableCell></TableRow>}
                {tabela.linhas.slice(0, NA_PREVIA).map((l, i) => (
                  <TableRow key={i}>
                    {colunas.map((c) => {
                      const v = c.ler(l);
                      return <TableCell key={c.chave} className={cn("max-w-72 truncate whitespace-nowrap", c.numero && "text-right")}>{c.mostrar ? c.mostrar(v) : v ?? "—"}</TableCell>;
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CartaoDeRelatorio>

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir o relatório "${excluindo?.name ?? ""}"?`} onConfirmar={excluir} onFechar={() => setExcluindo(null)}>
        Só o modelo salvo é apagado. Os dados do CRM não mudam.
      </ConfirmarExclusao>
    </div>
  );
}
