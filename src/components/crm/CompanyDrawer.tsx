import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CamposDaEmpresa, dadosDaEmpresa, paraGravar, type DadosDaEmpresa } from "@/components/crm/CamposDaEmpresa";
import { CamposExtras } from "@/components/crm/CamposExtras";
import { BlocoDeDados, LinhaDeNegocio, NavegarNasFichas } from "@/components/crm/Ficha";
import { focarAJanela, type Vizinhas } from "@/components/crm/vizinhas";
import { useCriar } from "@/components/criar/criar";
import { Briefcase, ChevronDown, Edit2, Loader2, Plus, UserPlus } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { PageTabs } from "@/components/layout/PageTabs";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetFooter, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useCamposPersonalizados } from "@/hooks/queries/useCamposPersonalizados";
import { companiesKeys, useUpdateCompany } from "@/hooks/queries/useCompanies";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { obrigatorioFaltando, textoDoCampo, valoresDe, type ValoresExtras } from "@/lib/campos-extras";
import { nomeDoContato } from "@/lib/contato-formato";
import { formatarData, formatarMoedaInteira, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";

type Company = Database["public"]["Tables"]["companies"]["Row"];

/**
 * Quantas pessoas a ficha lista antes de dizer "e mais N". Constante porque aparece em DOIS
 * lugares, o corte e o aviso: divergir faria a tela dizer "mais 3" mostrando 20 de 25.
 */
const LIMITE_CONTATOS = 20;

/** Uma empresa grande pode ter centenas; a ficha lê as mais recentes. */
const TETO = 500;

async function lerLigados(id: string, orgId: string) {
  const [contatos, negocios, etapas] = await Promise.all([
    supabase.from("contacts").select("id, first_name, last_name, email, title").eq("company_id", id)
      .order("created_at", { ascending: false }).limit(TETO).throwOnError(),
    supabase.from("deals").select("id, title, status, stage_id, value, currency").eq("company_id", id)
      .order("created_at", { ascending: false }).limit(TETO).throwOnError(),
    supabase.from("pipeline_stages").select("id, name").eq("org_id", orgId).throwOnError(),
  ]);
  return { contatos: contatos.data ?? [], negocios: negocios.data ?? [], etapas: etapas.data ?? [] };
}

type Props = {
  company: Company | null;
  onClose: () => void;
  onUpdate: () => void;
  /** A anterior e a próxima da lista de onde a ficha foi aberta. */
  vizinhas?: Vizinhas;
};

/** A gaveta. Fechar com algo digitado pergunta antes; passar para a vizinha, também. */
export function CompanyDrawer({ company, onClose, onUpdate, vizinhas }: Props) {
  const fechamento = useFechamento(onClose);
  /** Quem continua na tela enquanto a gaveta sai. */
  const mostrada = useEnquantoAberto(!!company, company);
  /** Fica aqui, e não na ficha: de uma empresa para a próxima, a aba aberta continua a mesma. */
  const [aba, setAba] = useState("overview");
  useEffect(() => { if (!company) setAba("overview"); }, [company]);
  return (
    <>
      <Sheet open={!!company} onOpenChange={(o) => { if (!o) fechamento.fechar(); }}>
        <SheetContent aria-describedby={undefined} onOpenAutoFocus={focarAJanela} className="p-0 sm:max-w-[520px] sm:p-0">
          {vizinhas && <NavegarNasFichas vizinhas={vizinhas} fechamento={fechamento} />}
          {mostrada && <FichaDaEmpresa key={mostrada.id} company={mostrada} fechamento={fechamento} onUpdate={onUpdate} aba={aba} setAba={setAba} comVizinhas={!!vizinhas} />}
        </SheetContent>
      </Sheet>
      {fechamento.pergunta}
    </>
  );
}

function FichaDaEmpresa({ company: recebida, fechamento, onUpdate, aba, setAba, comVizinhas }: {
  company: Company; fechamento: Fechamento; onUpdate: () => void; aba: string; setAba: (aba: string) => void; comVizinhas: boolean;
}) {
  const { toast } = useToast();
  const agir = useAcao();
  const criar = useCriar();
  const campos = useCamposPersonalizados("companies");
  const { mutateAsync: atualizar } = useUpdateCompany();

  /** O que acabou de ser gravado: quem abre pelo negócio passa uma cópia que não se atualiza. */
  const [salva, setSalva] = useState<Company | null>(null);
  useEffect(() => setSalva(null), [recebida]);
  const company = salva ?? recebida;

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dados, setDados] = useState<DadosDaEmpresa>(() => dadosDaEmpresa());
  const [extras, setExtras] = useState<ValoresExtras>({});
  const { comecar } = useRascunho(fechamento, { dados, extras }, { ativo: editing, ocupado: saving });

  const ligados = useQuery({
    queryKey: [...companiesKeys.all(recebida.org_id), "ligados", recebida.id],
    refetchOnMount: "always",
    queryFn: () => lerLigados(recebida.id, recebida.org_id),
  });

  const valores = valoresDe(company.campos_extras);
  const { contatos = [], negocios = [], etapas = [] } = ligados.data ?? {};
  const soma = (situacao: string) => negocios.filter((d) => (d.status ?? "open") === situacao).reduce((s, d) => s + (Number(d.value) || 0), 0);
  const semResposta = ligados.isError
    ? <ErrorState descricao="" onTentarNovamente={() => void ligados.refetch()} className="py-6" />
    : ligados.isPending ? <LoadingState linhas={2} /> : null;

  const editar = () => {
    const daEmpresa = dadosDaEmpresa(company);
    setDados(daEmpresa); setExtras(valores); setEditing(true);
    comecar({ dados: daEmpresa, extras: valores });
  };
  const novoContato = () => criar({ tipo: "contato", empresa: company.id });
  const novoNegocio = () => criar({ tipo: "negocio", empresa: company.id });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!dados.name.trim()) { toast({ title: "O nome não pode ficar vazio", variant: "destructive" }); return; }
    const faltando = obrigatorioFaltando(campos, extras);
    if (faltando) {
      toast({ title: `Preencha “${faltando.field_label}”`, description: "O campo é obrigatório.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const ok = await agir(async () => {
      setSalva(await atualizar({ id: company.id, company: { ...paraGravar(dados), ...(campos.length > 0 ? { campos_extras: extras as Json } : {}) } }));
    }, { ok: "Empresa atualizada", erro: "Não foi possível salvar a empresa" });
    setSaving(false);
    if (!ok) return;
    setEditing(false);
    onUpdate();
  };

  return (
    <>
        <div className="border-b border-border px-6 pb-4 pt-6">
          <div className={cn("flex items-start gap-3", comVizinhas ? "pr-28" : "pr-10")}>
            <Iniciais nome={company.name} forma="empresa" tamanho="lg" />
            <div className="min-w-0 flex-1">
              <SheetTitle className="break-words">{company.name}</SheetTitle>
              {(company.industry || company.domain) && <p className="text-sm text-muted-foreground">{[company.industry, company.domain].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
          {!editing && (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" onClick={editar}><Edit2 aria-hidden="true" />Editar</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline"><Plus aria-hidden="true" />Novo<ChevronDown aria-hidden="true" className="!h-3 !w-3" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onSelect={novoContato}><UserPlus aria-hidden="true" />Contato</DropdownMenuItem>
                    <DropdownMenuItem onSelect={novoNegocio}><Briefcase aria-hidden="true" />Negócio</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-4">
                {[["Negócios", String(negocios.length)], ["Em aberto", formatarMoedaInteira(soma("open"))], ["Ganho", formatarMoedaInteira(soma("won"))]].map(([rotulo, valor]) => (
                  <div key={rotulo} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{rotulo}</dt>
                    <dd className="truncate text-base font-semibold tabular-nums">{ligados.data ? valor : "—"}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </div>

        {editing ? (
          <form onSubmit={salvar} className="flex flex-1 flex-col px-6 pt-5">
            <div className="space-y-3">
              <CamposDaEmpresa dados={dados} mudar={(p) => setDados((d) => ({ ...d, ...p }))} />
              <CamposExtras campos={campos} valores={extras} onChange={(k, v) => setExtras((e) => ({ ...e, [k]: v }))} />
            </div>
            <SheetFooter className="mt-auto pb-4">
              <Button type="button" variant="outline" onClick={() => fechamento.fechar(() => setEditing(false))} disabled={saving}>Cancelar</Button>
              <Button type="submit" disabled={saving}>{saving && <Loader2 aria-hidden="true" className="animate-spin" />}Salvar</Button>
            </SheetFooter>
          </form>
        ) : (
          <Tabs value={aba} onValueChange={setAba} className="px-6 pb-6 pt-2">
            <PageTabs abas={[
              { valor: "overview", rotulo: "Visão geral" },
              { valor: "contacts", rotulo: "Contatos" },
              { valor: "deals", rotulo: "Negócios" },
            ]} />

            <TabsContent value="overview" className="mt-5">
              <BlocoDeDados titulo="Dados da empresa" itens={[
                ["Segmento", company.industry],
                ["Funcionários", company.size?.replace("-", " a ")],
                ["Receita anual", company.revenue && formatarMoedaInteira(Number(company.revenue))],
                ["Site", company.website && <Externo url={company.website}>{company.website}</Externo>],
                ["LinkedIn", company.linkedin_url && <Externo url={company.linkedin_url}>Abrir página</Externo>],
                ...campos.map((c): [string, string] => [c.field_label, textoDoCampo(c, valores[c.field_key])]),
                ["Criada em", company.created_at && formatarData(company.created_at)],
              ]} />
            </TabsContent>

            <TabsContent value="contacts" className="-mx-2 mt-3">
              {semResposta ?? (contatos.length === 0 ? <Vazio acao={<Button variant="outline" size="sm" onClick={novoContato}><Plus aria-hidden="true" />Novo contato</Button>}>Nenhum contato vinculado</Vazio> : (
                <>
                  {contatos.slice(0, LIMITE_CONTATOS).map((c) => {
                    const nome = nomeDoContato(c.first_name, c.last_name);
                    const detalhe = [c.title, c.email].filter(Boolean).join(" · ");
                    return (
                      <Link key={c.id} to={`/contacts?id=${c.id}`}
                        className="flex min-h-row items-center gap-3 rounded-md px-2 py-2 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <Iniciais nome={nome} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{nome}</span>
                          {detalhe && <span className="block truncate text-xs text-muted-foreground">{detalhe}</span>}
                        </span>
                      </Link>
                    );
                  })}
                  {contatos.length > LIMITE_CONTATOS && (
                    <Button variant="link" asChild className="mt-1 px-2">
                      <Link to={`/contacts?empresa=${company.id}`}>
                        Ver {contatos.length === TETO ? "todos os contatos" : `mais ${contatos.length - LIMITE_CONTATOS} ${pluralizar(contatos.length - LIMITE_CONTATOS, "contato")}`}
                      </Link>
                    </Button>
                  )}
                </>
              ))}
            </TabsContent>

            <TabsContent value="deals" className="-mx-2 mt-3">
              {semResposta ?? (negocios.length === 0 ? <Vazio acao={<Button variant="outline" size="sm" onClick={novoNegocio}><Plus aria-hidden="true" />Novo negócio</Button>}>Nenhum negócio vinculado</Vazio>
                : negocios.map((d) => <LinhaDeNegocio key={d.id} negocio={d} etapas={etapas} />))}
            </TabsContent>
          </Tabs>
        )}
    </>
  );
}

function Externo({ url, children }: { url: string; children: React.ReactNode }) {
  return <a href={/^https?:/i.test(url) ? url : `https://${url}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{children}</a>;
}

function Vazio({ children, acao }: { children: React.ReactNode; acao: React.ReactNode }) {
  return <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-muted-foreground">{children}{acao}</div>;
}
