/**
 * Assinatura de e-mail da própria pessoa.
 *
 * Grava em email_connections.signature_html, camada que o gmail-send privilegia sobre a da
 * empresa. Quem não preencher continua herdando a da empresa; esta só sobrepõe.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { FormularioDeAssinatura } from "@/components/settings/FormularioDeAssinatura";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { useMarca } from "@/hooks/useMarca";
import { montarAssinaturaHtml, temAssinatura, type DadosAssinatura } from "@/lib/email-signature";
import { gravar } from "@/lib/erro-supabase";

export function MinhaAssinatura({ connectionId, emailDaConta }: {
  connectionId: string;
  /** Sugestão inicial para o campo de e-mail: a conta que a pessoa conectou. */
  emailDaConta: string;
}) {
  const agir = useAcao();
  const { marca } = useMarca();
  const [dados, setDados] = useState<DadosAssinatura>({});
  const [salvando, setSalvando] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["minha-assinatura", connectionId],
    refetchOnMount: "always",
    queryFn: async () => ((await supabase.from("email_connections").select("signature_fields").eq("id", connectionId).maybeSingle().throwOnError())
      .data?.signature_fields ?? {}) as DadosAssinatura,
  });

  // O e-mail só é sugerido quando ainda não há assinatura nenhuma.
  useEffect(() => { if (data) setDados(temAssinatura(data) ? data : { email: emailDaConta }); }, [data, emailDaConta]);

  const salvar = async () => {
    const html = montarAssinaturaHtml(dados, marca.cor);
    setSalvando(true);
    await agir(() => gravar(supabase.from("email_connections").update({
      signature_fields: dados as Json,
      // Vazio vira null, e o envio cai na assinatura da empresa em vez de um bloco em branco.
      signature_html: html || null,
    }).eq("id", connectionId)), html
      ? { ok: "Assinatura salva", detalhe: "Vale para os próximos e-mails.", erro: "Não foi possível salvar" }
      : { ok: "Assinatura removida", detalhe: "Seus e-mails voltam a usar a da empresa.", erro: "Não foi possível salvar" });
    setSalvando(false);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Minha assinatura</CardTitle>
        <CardDescription>Vai no fim dos e-mails que você envia pelo CRM. Em branco, vale a da empresa.</CardDescription>
      </CardHeader>
      <CardContent>
        {isError ? <ErrorState titulo="Não foi possível carregar a assinatura" onTentarNovamente={() => void refetch()} />
          : !data ? <LoadingState linhas={4} />
          : <FormularioDeAssinatura dados={dados} onChange={setDados} onSalvar={() => void salvar()} salvando={salvando} imagem="foto"
              vazia="Preencha um campo para ver a prévia. Sem assinatura própria, seus e-mails usam a da empresa." />}
      </CardContent>
    </Card>
  );
}
