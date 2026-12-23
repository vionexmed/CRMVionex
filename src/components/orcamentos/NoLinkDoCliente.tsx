import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Campo } from "@/components/padrao";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { problemasNoLink, type NoLink } from "@/lib/orcamento-no-link";
import { recebimentoDeSettings } from "../../../supabase/functions/_shared/orcamento/pix";

/** A mensagem de abertura, a assinatura e o pagamento: a parte do orçamento que só existe no link. */
export function NoLinkDoCliente({ valor: v, onChange, moeda, tentou }: { valor: NoLink; onChange: (v: NoLink) => void; moeda: string; tentou: boolean }) {
  const { data: organizacao } = useOrganizacao();
  const recebimento = recebimentoDeSettings(organizacao?.settings);
  const mudar = (parte: Partial<NoLink>) => onChange({ ...v, ...parte });
  const erros = problemasNoLink(v);
  // Pix é só em real. Ligado antes de a chave sair das configurações, continua dando para desligar.
  const podePix = moeda === "BRL" && !!organizacao && (!!recebimento || v.pix);
  return (
    <section aria-label="No link do cliente" className="space-y-4">
      <h3 className="vx-titulo-secao">No link do cliente</h3>
      <Campo rotulo="Mensagem de abertura" ajuda="Aparece no alto, com o nome de quem é responsável.">
        <Textarea value={v.mensagem} maxLength={2000} rows={3} placeholder="Ex.: Oi, Ana! Aqui está o que conversamos ontem." onChange={(e) => mudar({ mensagem: e.target.value })} />
      </Campo>
      <Marcar valor={v.pedir_assinatura} mudar={(pedir_assinatura) => mudar({ pedir_assinatura })} detalhe="Para aprovar, o cliente informa o CPF ou CNPJ e assina na tela.">Pedir assinatura</Marcar>
      <div>
        <Marcar
          valor={v.pix && moeda === "BRL"} mudar={(pix) => mudar({ pix })} desligado={!podePix}
          detalhe={moeda !== "BRL" ? "Só para orçamento em real."
            : organizacao && !recebimento ? <>Falta a chave da empresa. <Link to="/settings?aba=general#pix" target="_blank" className="text-primary hover:underline">Cadastrar chave Pix</Link></>
              : "Depois de aprovar, o cliente vê o QR code com o valor certo."}
        >
          Receber por Pix
        </Marcar>
        {v.pix && moeda === "BRL" && (
          <Campo rotulo="Entrada (%)" ajuda="Vazio cobra o valor todo." erro={tentou ? erros.entrada : null} className="ml-7 mt-2 max-w-40">
            <Input value={v.entrada} inputMode="numeric" className="tabular-nums" onChange={(e) => mudar({ entrada: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
          </Campo>
        )}
      </div>
      <Campo rotulo="Link de pagamento" ajuda="Cartão, boleto ou outra forma. Aparece depois da aprovação." erro={tentou ? erros.endereco : null}>
        <Input value={v.endereco} type="url" placeholder="https://" onChange={(e) => mudar({ endereco: e.target.value })} />
      </Campo>
    </section>
  );
}

function Marcar({ valor, mudar, detalhe, desligado, children }: { valor: boolean; mudar: (v: boolean) => void; detalhe: ReactNode; desligado?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <label className="contents">
        <Checkbox checked={valor} disabled={desligado} onCheckedChange={(x) => mudar(x === true)} className="mt-0.5" />
        <span className="sr-only">{children}</span>
      </label>
      <div className="min-w-0 text-sm"><p aria-hidden="true">{children}</p><p className="text-xs text-muted-foreground">{detalhe}</p></div>
    </div>
  );
}
