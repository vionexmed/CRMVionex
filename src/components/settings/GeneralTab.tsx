import { useEffect, useState, type FormEvent } from "react";
import { Plus, X } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem, Campo } from "@/components/padrao";
import { EmpresaNosDocumentos } from "@/components/settings/EmpresaNosDocumentos";
import { MarcaDaEmpresa } from "@/components/settings/MarcaDaEmpresa";
import { RecebimentoPorPix } from "@/components/settings/RecebimentoPorPix";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganizacao, useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { DEFAULT_INDUSTRIES } from "@/hooks/useIndustries";
import { MOEDAS } from "@/lib/formato";

/** O perfil pessoal é outra seção: esta é só da empresa. */
export function GeneralTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const { role } = useAuth();
  const { data, isError, refetch } = useOrganizacao();
  const salvar = useSalvarOrganizacao();
  const [form, setForm] = useState({ nome: "", moeda: "BRL" });
  const [novo, setNovo] = useState("");

  useEffect(() => {
    if (data) setForm({
      nome: data.nome,
      moeda: (data.settings.currency as string) || "BRL",
    });
  }, [data]);

  if (isError) return <ErrorState titulo="Não foi possível carregar os dados da empresa" onTentarNovamente={() => void refetch()} />;
  if (!orgId || !data) return <LoadingState linhas={4} />;

  // A regra é do banco: só o proprietário altera a empresa.
  const soLeitura = role !== "owner";
  const salvos = data.settings.industries as string[] | undefined;
  const segmentos = Array.isArray(salvos) && salvos.length > 0 ? salvos : DEFAULT_INDUSTRIES;

  const salvarEmpresa = (e: FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return;
    void agir(() => salvar.mutateAsync({ nome: form.nome.trim(), settings: { currency: form.moeda } }),
      { ok: "Empresa atualizada", erro: "Não foi possível salvar" });
  };
  const salvarSegmentos = (lista: string[]) => agir(() => salvar.mutateAsync({ settings: { industries: lista } }), { erro: "Não foi possível salvar os segmentos" });
  const adicionar = async (e: FormEvent) => {
    e.preventDefault();
    const nome = novo.trim();
    if (!nome || segmentos.includes(nome)) return;
    if (await salvarSegmentos([...segmentos, nome])) setNovo("");
  };

  return (
    <>
      {soLeitura && <BarraDeMensagem>Só o proprietário da conta pode alterar os dados da empresa.</BarraDeMensagem>}

      <Card>
        <CardHeader><CardTitle>Empresa</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={salvarEmpresa}>
            <fieldset disabled={soLeitura} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo rotulo="Nome" erro={form.nome.trim() ? null : "Informe o nome da empresa."}>
                <Input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              </Campo>
              <Campo rotulo="Moeda dos negócios novos">
                {(p) => (
                  <Select value={form.moeda} onValueChange={(moeda) => setForm({ ...form, moeda })} disabled={soLeitura}>
                    <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MOEDAS.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </Campo>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" disabled={!form.nome.trim() || salvar.isPending}>Salvar</Button>
              </div>
            </fieldset>
          </form>
        </CardContent>
      </Card>

      <MarcaDaEmpresa soLeitura={soLeitura} />

      <EmpresaNosDocumentos soLeitura={soLeitura} />

      <RecebimentoPorPix soLeitura={soLeitura} />

      <Card>
        <CardHeader>
          <CardTitle>Segmentos</CardTitle>
          <CardDescription>As opções de segmento no cadastro de empresas</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="flex flex-wrap gap-2">
            {segmentos.map((s) => (
              <li key={s}>
                <Badge variant="secondary" className={soLeitura ? undefined : "gap-1 pr-1"}>
                  {s}
                  {!soLeitura && (
                    <button type="button" aria-label={`Remover o segmento ${s}`} disabled={salvar.isPending || segmentos.length === 1}
                      onClick={() => void salvarSegmentos(segmentos.filter((x) => x !== s))}
                      className="flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-pressionado hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-desabilitado">
                      <X aria-hidden="true" className="h-3 w-3" />
                    </button>
                  )}
                </Badge>
              </li>
            ))}
          </ul>
          {!soLeitura && (
            <form onSubmit={adicionar} className="flex gap-2">
              <Input placeholder="Novo segmento" aria-label="Novo segmento" value={novo} onChange={(e) => setNovo(e.target.value)} className="flex-1" />
              <Button type="submit" variant="outline" disabled={!novo.trim() || salvar.isPending}><Plus aria-hidden="true" />Adicionar</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </>
  );
}
