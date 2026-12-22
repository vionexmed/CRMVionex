import { useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Building2, CheckSquare, Download, Loader2, Upload, Users, type TipoIcone } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { exportarCSV } from "@/lib/csv";
import { mensagemErro } from "@/lib/erro-supabase";
import { buscarEmBlocos } from "@/lib/paginar";
import { chaveDoDia, formatarNumero, pluralizar } from "@/lib/formato";

type Tabela = { tabela: "contacts" | "companies" | "deals" | "activities"; rotulo: string; arquivo: string; unidade: string; Icone: TipoIcone; importar?: string };
const TABELAS: Tabela[] = [
  { tabela: "contacts", rotulo: "Contatos", arquivo: "contatos", unidade: "contato", Icone: Users, importar: "/contacts" },
  { tabela: "companies", rotulo: "Empresas", arquivo: "empresas", unidade: "empresa", Icone: Building2, importar: "/companies" },
  { tabela: "deals", rotulo: "Negócios", arquivo: "negocios", unidade: "negócio", Icone: Briefcase },
  { tabela: "activities", rotulo: "Atividades", arquivo: "atividades", unidade: "atividade", Icone: CheckSquare },
];

export function ImportExportTab({ orgId }: { orgId: string | null }) {
  const { toast } = useToast();
  const [exportando, setExportando] = useState<string | null>(null);

  const exportar = async (t: Tabela) => {
    if (!orgId) return;
    setExportando(t.tabela);
    try {
      // Em blocos: o servidor corta em 1000 linhas sem avisar, e a planilha saía pela metade.
      const linhas = await buscarEmBlocos<Record<string, unknown>>((de, ate) =>
        supabase.from(t.tabela).select("*").eq("org_id", orgId).order("id").range(de, ate));
      if (linhas.length === 0) { toast({ title: "Nada para exportar", description: `Ainda não há ${t.rotulo.toLowerCase()}.` }); return; }
      exportarCSV(linhas, `${t.arquivo}-${chaveDoDia(new Date())}`);
      toast({ title: `${formatarNumero(linhas.length)} ${pluralizar(linhas.length, t.unidade)} na planilha` });
    } catch (e: unknown) {
      toast({ title: "Não foi possível exportar", description: mensagemErro(e), variant: "destructive" });
    } finally {
      setExportando(null);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Planilhas</CardTitle>
          <CardDescription>A exportação leva todos os registros da empresa, em CSV que abre no Excel.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            {TABELAS.map((t) => (
              <li key={t.tabela} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <t.Icone aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 text-sm">{t.rotulo}</span>
                {t.importar && (
                  <Button asChild variant="ghost" size="sm"><Link to={`${t.importar}?action=import`} aria-label={`Importar ${t.rotulo.toLowerCase()}`}><Upload aria-hidden="true" />Importar</Link></Button>
                )}
                <Button variant="outline" size="sm" disabled={exportando !== null} onClick={() => void exportar(t)} aria-label={`Exportar ${t.rotulo.toLowerCase()}`}>
                  {exportando === t.tabela ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}Exportar
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Antes de importar</CardTitle>
          <CardDescription>
            Qualquer CSV serve. Você diz a que campo cada coluna corresponde e vê uma amostra antes de gravar. Contato que já existe,
            pelo e-mail ou telefone, pode ser atualizado ou ignorado, sem entrar em dobro.
          </CardDescription>
        </CardHeader>
      </Card>
    </>
  );
}
