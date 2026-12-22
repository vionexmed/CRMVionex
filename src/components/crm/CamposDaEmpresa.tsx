import { Escolher } from "@/components/crm/Ficha";
import { Campo, CampoDeValor } from "@/components/padrao";
import { Input } from "@/components/ui/input";
import { useIndustries } from "@/hooks/useIndustries";
import type { Database } from "@/integrations/supabase/types";

type Company = Database["public"]["Tables"]["companies"]["Row"];

const TAMANHOS = ["1-10", "11-50", "51-200", "201-500", "500+"];

export type DadosDaEmpresa = {
  name: string; domain: string; industry: string; size: string; revenue: number | null; website: string; linkedin_url: string;
};

export const dadosDaEmpresa = (c?: Company | null): DadosDaEmpresa => ({
  name: c?.name ?? "", domain: c?.domain ?? "", industry: c?.industry ?? "", size: c?.size ?? "",
  revenue: c?.revenue === null || c?.revenue === undefined ? null : Number(c.revenue),
  website: c?.website ?? "", linkedin_url: c?.linkedin_url ?? "",
});

/** Como o banco guarda: vazio é nulo. */
export const paraGravar = (d: DadosDaEmpresa) => ({
  name: d.name.trim(), domain: d.domain.trim() || null, industry: d.industry || null, size: d.size || null,
  revenue: d.revenue, website: d.website.trim() || null, linkedin_url: d.linkedin_url.trim() || null,
});

/** Os campos de uma empresa, os mesmos ao cadastrar e ao editar. */
export function CamposDaEmpresa({ dados, mudar }: { dados: DadosDaEmpresa; mudar: (patch: Partial<DadosDaEmpresa>) => void }) {
  const { industries } = useIndustries();
  // O valor gravado entra mesmo fora da lista: sem isso o campo abria vazio.
  const segmentos = [...new Set([...industries, dados.industry].filter(Boolean))];
  return (
    <>
      <Campo rotulo="Nome"><Input required value={dados.name} onChange={(e) => mudar({ name: e.target.value })} /></Campo>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo rotulo="Segmento"><Escolher valor={dados.industry} aoMudar={(industry) => mudar({ industry })} opcoes={segmentos.map((s) => [s, s])} /></Campo>
        <Campo rotulo="Funcionários"><Escolher valor={dados.size} aoMudar={(size) => mudar({ size })} opcoes={TAMANHOS.map((t) => [t, t.replace("-", " a ")])} /></Campo>
      </div>
      <Campo rotulo="Receita anual"><CampoDeValor valor={dados.revenue} onChange={(revenue) => mudar({ revenue })} /></Campo>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo rotulo="Domínio"><Input value={dados.domain} onChange={(e) => mudar({ domain: e.target.value })} placeholder="clinica.com.br" /></Campo>
        <Campo rotulo="Site"><Input value={dados.website} onChange={(e) => mudar({ website: e.target.value })} placeholder="www.clinica.com.br" /></Campo>
      </div>
      <Campo rotulo="LinkedIn"><Input value={dados.linkedin_url} onChange={(e) => mudar({ linkedin_url: e.target.value })} placeholder="linkedin.com/company/…" /></Campo>
    </>
  );
}
