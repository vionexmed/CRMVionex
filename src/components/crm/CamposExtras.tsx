import { Campo, CampoDeValor } from "@/components/padrao";
import { Escolher } from "@/components/crm/Ficha";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import type { Json } from "@/integrations/supabase/types";
import { opcoesDoCampo, type CampoExtra, type ValoresExtras } from "@/lib/campos-extras";
import { lerNumero } from "@/lib/formato";

const TIPO_DO_INPUT: Record<string, string> = { date: "date", url: "url", email: "email" };

/** Os campos que a empresa criou em Configurações, no formulário da ficha. */
export function CamposExtras({ campos, valores, onChange }: {
  campos: CampoExtra[];
  valores: ValoresExtras;
  onChange: (chave: string, valor: Json) => void;
}) {
  return (
    <>
      {campos.map((c) => (
        <CampoDaEmpresa key={c.id} campo={c} valor={valores[c.field_key]} onChange={(v) => onChange(c.field_key, v)} />
      ))}
    </>
  );
}

function CampoDaEmpresa({ campo: c, valor, onChange }: { campo: CampoExtra; valor: Json | undefined; onChange: (v: Json) => void }) {
  const texto = typeof valor === "string" || typeof valor === "number" ? String(valor) : "";
  const rotulo = c.is_required ? `${c.field_label} (obrigatório)` : c.field_label;

  if (c.field_type === "checkbox") {
    return (
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox checked={valor === true || valor === "true"} onCheckedChange={(v) => onChange(v === true)} />{c.field_label}
      </label>
    );
  }
  if (c.field_type === "multi_select") {
    const marcadas = Array.isArray(valor) ? (valor as string[]) : [];
    return (
      <fieldset className="space-y-2">
        <legend className="text-sm">{rotulo}</legend>
        {opcoesDoCampo(c).map((o) => (
          <label key={o} className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={marcadas.includes(o)} onCheckedChange={(v) => onChange(v === true ? [...marcadas, o] : marcadas.filter((m) => m !== o))} />{o}
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <Campo rotulo={rotulo}>
      {c.field_type === "select" ? <Escolher valor={texto} aoMudar={onChange} opcoes={opcoesDoCampo(c).map((o) => [o, o])} />
        : c.field_type === "currency" ? <CampoDeValor valor={lerNumero(texto)} onChange={onChange} />
        : c.field_type === "textarea" ? <Textarea rows={3} value={texto} onChange={(e) => onChange(e.target.value)} />
        : c.field_type === "phone" ? <PhoneInput value={texto} onChange={onChange} />
        : c.field_type === "number"
          ? <Input inputMode="decimal" defaultValue={texto.replace(".", ",")} onChange={(e) => onChange(lerNumero(e.target.value))} />
          : <Input type={TIPO_DO_INPUT[c.field_type] ?? "text"} value={texto} onChange={(e) => onChange(e.target.value)} />}
    </Campo>
  );
}
