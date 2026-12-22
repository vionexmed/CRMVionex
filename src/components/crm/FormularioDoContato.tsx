import { useMemo } from "react";
import { CamposExtras } from "@/components/crm/CamposExtras";
import { Escolher, GrupoDeCampos } from "@/components/crm/Ficha";
import { SeletorDeOrigem } from "@/components/crm/SeletorDeOrigem";
import { Campo, SeletorComBusca } from "@/components/padrao";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import type { Database } from "@/integrations/supabase/types";
import type { CampoExtra, ValoresExtras } from "@/lib/campos-extras";
import {
  AREAS_ATUACAO, FAIXAS_PACIENTES_MES, faixaPacientesDe, INTERESSE_EDUCACAO_LABELS, LIFECYCLE_LABELS, PAISES,
  POTENCIAL_LABELS, type InteresseEducacao, type LifecycleStage, type PotencialNivel,
} from "@/lib/contact-options";

type Contact = Database["public"]["Tables"]["contacts"]["Row"];
type Company = Database["public"]["Tables"]["companies"]["Row"];

/** O que a ficha guarda em `contacts.metadata`. */
export type DadosNoMetadata = { pais: string; cidade: string; interesse: string; empresa_manual: string; source: string };

/** O valor gravado entra mesmo fora da lista: sem isso o campo abria vazio e salvar o apagava. */
const comAtual = (lista: readonly string[], atual: string | null | undefined) =>
  [...new Set([...lista, atual].filter((v): v is string => !!v))].map((v) => [v, v] as const);

/** Os campos da edição do contato. Quem valida e grava é a gaveta. */
export function FormularioDoContato({ form, mudar, meta, mudarMeta, companies, campos, extras, mudarExtra, onTelefone }: {
  form: Partial<Contact>;
  mudar: (patch: Partial<Contact>) => void;
  meta: DadosNoMetadata;
  mudarMeta: (patch: Partial<DadosNoMetadata>) => void;
  companies: Company[];
  campos: CampoExtra[];
  extras: ValoresExtras;
  mudarExtra: React.ComponentProps<typeof CamposExtras>["onChange"];
  onTelefone: (e164: string, valido: boolean) => void;
}) {
  const empresas = useMemo(() => companies.map((c) => ({ valor: c.id, rotulo: c.name, busca: c.domain })), [companies]);

  return (
    <div className="space-y-6">
      <GrupoDeCampos titulo="Contato">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Nome"><Input required value={form.first_name ?? ""} onChange={(e) => mudar({ first_name: e.target.value })} /></Campo>
          <Campo rotulo="Sobrenome"><Input value={form.last_name ?? ""} onChange={(e) => mudar({ last_name: e.target.value })} /></Campo>
        </div>
        <Campo rotulo="Telefone"><PhoneInput value={form.phone ?? ""} onChange={onTelefone} /></Campo>
        <Campo rotulo="E-mail"><Input type="email" value={form.email ?? ""} onChange={(e) => mudar({ email: e.target.value })} /></Campo>
        <Campo rotulo="Empresa">
          {(p) => companies.length > 0 ? (
            <SeletorComBusca id={p.id} opcoes={empresas} valor={form.company_id || "none"} aoMudar={(v) => mudar({ company_id: v === "none" ? null : v })}
              permitirNenhum rotuloNenhum="Nenhuma" textoDaBusca="Buscar empresa" textoVazio="Nenhuma empresa encontrada." />
          ) : (
            <Input {...p} value={meta.empresa_manual} onChange={(e) => mudarMeta({ empresa_manual: e.target.value })} placeholder="Nome da empresa" />
          )}
        </Campo>
        {/* "Especialidade": o mesmo campo (`title`) que a lista de Contatos mostra com esse nome. */}
        <Campo rotulo="Especialidade"><Escolher valor={form.title} aoMudar={(title) => mudar({ title })} opcoes={comAtual(AREAS_ATUACAO, form.title)} vazio="Nenhuma" /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Cidade"><Input value={meta.cidade} onChange={(e) => mudarMeta({ cidade: e.target.value })} placeholder="Ex.: São Paulo" /></Campo>
          <Campo rotulo="País"><Escolher valor={meta.pais} aoMudar={(pais) => mudarMeta({ pais })} opcoes={comAtual(PAISES, meta.pais)} /></Campo>
        </div>
        <Campo rotulo="LinkedIn"><Input value={form.linkedin_url ?? ""} onChange={(e) => mudar({ linkedin_url: e.target.value })} placeholder="linkedin.com/in/…" /></Campo>
      </GrupoDeCampos>

      <GrupoDeCampos titulo="Relacionamento">
        {/* Em que ponto está e de onde veio, lado a lado. Sem estágio gravado vale 'lead', o
            padrão da coluna: qualquer outro marcaria a pessoa sem ninguém ter decidido isso. */}
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Ciclo de vida">
            <Escolher valor={form.lifecycle_stage ?? "lead"} vazio={null} aoMudar={(v) => mudar({ lifecycle_stage: v as LifecycleStage })}
              opcoes={Object.entries(LIFECYCLE_LABELS)} />
          </Campo>
          <Campo rotulo="Origem">{(p) => <SeletorDeOrigem id={p.id} valor={meta.source} aoMudar={(source) => mudarMeta({ source })} />}</Campo>
        </div>
        <Campo rotulo="Produto de interesse"><Input value={meta.interesse} onChange={(e) => mudarMeta({ interesse: e.target.value })} placeholder="Ex.: ondas de choque" /></Campo>
      </GrupoDeCampos>

      {/* Nenhum tem valor padrão: "não informado" é diferente de "baixo". */}
      <GrupoDeCampos titulo="Potencial além do equipamento">
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Pacientes por mês">
            <Escolher valor={faixaPacientesDe(form.pacientes_mes_min, form.pacientes_mes_max)?.value} opcoes={FAIXAS_PACIENTES_MES.map((f) => [f.value, f.label])}
              aoMudar={(v) => {
                const faixa = FAIXAS_PACIENTES_MES.find((f) => f.value === v);
                mudar({ pacientes_mes_min: faixa?.min ?? null, pacientes_mes_max: faixa?.max ?? null });
              }} />
          </Campo>
          <Campo rotulo="Usa ondas de choque">
            <Escolher valor={form.usa_ondas_choque === true ? "sim" : form.usa_ondas_choque === false ? "nao" : ""}
              opcoes={[["sim", "Sim"], ["nao", "Não"]]} aoMudar={(v) => mudar({ usa_ondas_choque: v ? v === "sim" : null })} />
          </Campo>
        </div>
        <Campo rotulo="Equipamento atual"><Input value={form.equipamento_atual ?? ""} onChange={(e) => mudar({ equipamento_atual: e.target.value })} placeholder="Ex.: BTL, Storz, EMS" /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Potencial de compra">
            <Escolher valor={form.potencial_compra} opcoes={Object.entries(POTENCIAL_LABELS)} aoMudar={(v) => mudar({ potencial_compra: (v || null) as PotencialNivel | null })} />
          </Campo>
          <Campo rotulo="Potencial de aluguel">
            <Escolher valor={form.potencial_aluguel} opcoes={Object.entries(POTENCIAL_LABELS)} aoMudar={(v) => mudar({ potencial_aluguel: (v || null) as PotencialNivel | null })} />
          </Campo>
        </div>
        <Campo rotulo="Interesse em educação médica">
          <Escolher valor={form.interesse_educacao} opcoes={Object.entries(INTERESSE_EDUCACAO_LABELS)} aoMudar={(v) => mudar({ interesse_educacao: (v || null) as InteresseEducacao | null })} />
        </Campo>
      </GrupoDeCampos>

      {campos.length > 0 && (
        <GrupoDeCampos titulo="Outros dados"><CamposExtras campos={campos} valores={extras} onChange={mudarExtra} /></GrupoDeCampos>
      )}
    </div>
  );
}
