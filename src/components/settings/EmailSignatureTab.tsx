import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Campo } from "@/components/padrao";
import { FormularioDeAssinatura } from "@/components/settings/FormularioDeAssinatura";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import type { DadosAssinatura } from "@/lib/email-signature";
import { gravar } from "@/lib/erro-supabase";

/** Nome do campo na assinatura → chave gravada em `integration_configs.config`, que o envio lê. */
const CHAVES: Record<keyof DadosAssinatura, string> = {
  fotoUrl: "signature_logo_url", nome: "signature_name", cargo: "signature_role", empresa: "signature_company",
  telefone: "signature_phone", email: "signature_email", site: "signature_website", extra: "signature_extra",
};

async function lerConfig(orgId: string) {
  const { data } = await supabase.from("integration_configs").select("id, config").eq("org_id", orgId).eq("provider", "gmail").maybeSingle().throwOnError();
  return { id: data?.id, config: (data?.config && typeof data.config === "object" ? data.config : {}) as Record<string, Json> };
}

/** A assinatura da empresa. A pessoal, quando existe, tem preferência sobre esta. */
export function EmailSignatureTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const chave = ["assinatura-da-empresa", orgId] as const;
  const { data, isError, refetch } = useQuery({ queryKey: chave, enabled: !!orgId, refetchOnMount: "always", queryFn: () => lerConfig(orgId!) });
  const [dados, setDados] = useState<DadosAssinatura>({});
  const [remetente, setRemetente] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!data) return;
    const texto = (k: string) => (typeof data.config[k] === "string" ? (data.config[k] as string) : "");
    setDados(Object.fromEntries(Object.entries(CHAVES).map(([campo, k]) => [campo, texto(k)])));
    setRemetente(texto("from_name"));
  }, [data]);

  if (isError) return <ErrorState titulo="Não foi possível carregar a assinatura" onTentarNovamente={() => void refetch()} />;
  if (!data) return <LoadingState linhas={5} />;

  const salvar = async () => {
    setSalvando(true);
    await agir(async () => {
      // Relê antes de gravar: esta linha também guarda a configuração do Gmail da empresa, e
      // uma leitura que falhasse aqui viraria uma segunda linha vazia por cima dela.
      const atual = await lerConfig(orgId!);
      const config = { ...atual.config, from_name: remetente.trim(), ...Object.fromEntries(Object.entries(CHAVES).map(([campo, k]) => [k, dados[campo as keyof DadosAssinatura] ?? ""])) };
      await gravar(atual.id
        ? supabase.from("integration_configs").update({ config }).eq("id", atual.id)
        : supabase.from("integration_configs").insert({ org_id: orgId!, provider: "gmail", config }));
      await cache.invalidateQueries({ queryKey: chave });
    }, { ok: "Assinatura salva", erro: "Não foi possível salvar" });
    setSalvando(false);
  };

  return (
    <Card>
      <CardContent className="pt-[var(--respiro)]">
        <FormularioDeAssinatura dados={dados} onChange={setDados} onSalvar={() => void salvar()} salvando={salvando} imagem="logo"
          vazia="Preencha um campo para ver a prévia."
          antes={(
            <Campo rotulo="Nome do remetente" className="sm:col-span-2" ajuda="O nome que aparece para quem recebe, ao lado do endereço.">
              <Input value={remetente} onChange={(e) => setRemetente(e.target.value)} placeholder="Ana, da Sua Empresa" />
            </Campo>
          )} />
      </CardContent>
    </Card>
  );
}
