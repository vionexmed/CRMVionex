import { useEffect, useState, type FormEvent } from "react";
import { Settings2 } from "@/components/icones";
import { CartaoDeIntegracao } from "@/components/integrations/CartaoDeIntegracao";
import { useContextoDoPainel } from "@/components/integrations/contexto-do-painel";
import { LogoSlack } from "@/components/integrations/logos-de-integracao";
import { PainelDeIntegracao } from "@/components/integrations/PainelDeIntegracao";
import { LinkExterno, Passos } from "@/components/integrations/Passos";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIntegracao, useRelerIntegracoes } from "@/hooks/queries/useIntegracoes";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { chamarFuncao } from "@/lib/api/funcoes";
import { gravar } from "@/lib/erro-supabase";

const DESCRICAO = "Resumo do dia no canal, às 20h";
const PASSOS = [
  { titulo: "Crie um app no Slack", detalhe: <>Em <LinkExterno href="https://api.slack.com/apps">api.slack.com/apps</LinkExterno>, clique em “Create New App”, depois “From scratch”, e escolha o espaço de trabalho.</> },
  { titulo: "Ative os webhooks", detalhe: "No menu do app, abra “Incoming Webhooks” e ligue a chave." },
  { titulo: "Escolha o canal", detalhe: "Clique em “Add New Webhook to Workspace” e escolha o canal que vai receber o resumo." },
  { titulo: "Cole o endereço", detalhe: "Copie o endereço gerado e cole no campo abaixo. Uma mensagem de teste chega no canal antes de salvar." },
];

export function CartaoDoSlack() {
  const { abrir, aberto, fechar } = useContextoDoPainel();
  const { data: cfg } = useIntegracao("slack");
  const reler = useRelerIntegracoes();
  const agir = useAcao();
  const [url, setUrl] = useState("");
  const [dias, setDias] = useState("7");
  const [salvando, setSalvando] = useState(false);

  const diasSalvos = String(cfg?.config?.stale_days ?? 7);
  useEffect(() => {
    if (aberto === "slack") { setUrl(""); setDias(diasSalvos); }
  }, [aberto, diasSalvos]);

  const diasOk = /^\d+$/.test(dias) && Number(dias) > 0;
  const urlOk = url.trim() ? url.trim().startsWith("https://hooks.slack.com/") : !!cfg;

  /**
   * `daily_summary: true` junto: o cron também lê essa chave, e quem a desligou no formulário
   * antigo ficaria sem resumo mesmo com a integração ligada.
   */
  const mudar = (patch: Record<string, Json>, ligado: boolean) =>
    gravar(supabase.from("integration_configs").update({ is_active: ligado, config: { ...cfg?.config, ...patch, daily_summary: true } as Json }).eq("id", cfg!.id));

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!diasOk || !urlOk || salvando) return;
    setSalvando(true);
    const novo = url.trim();
    // Com endereço novo, a função manda uma mensagem de teste ao Slack antes de gravar.
    const ok = await agir(
      () => novo ? chamarFuncao("validate-slack-webhook", { webhook_url: novo, channel: cfg?.config?.channel ?? "", stale_days: Number(dias) }) : mudar({ stale_days: Number(dias) }, true),
      novo
        ? { ok: "Slack conectado", detalhe: "Uma mensagem de teste acabou de chegar no canal.", erro: "Não foi possível conectar" }
        : { ok: "Slack atualizado", erro: "Não foi possível salvar" },
    );
    setSalvando(false);
    if (!ok) return;
    void reler();
    fechar();
  };

  const alternar = async (ligado: boolean) => {
    await agir(() => mudar({}, ligado), { erro: "Não foi possível mudar a integração" });
    void reler();
  };

  const ativo = !!cfg?.is_active;
  return (
    <>
      <CartaoDeIntegracao
        icone={LogoSlack} nome="Slack" descricao={DESCRICAO} estado={ativo ? "ativo" : "disponivel"}
        aoAlternar={cfg ? (v) => void alternar(v) : undefined}
        acoes={<Button variant="outline" size="sm" onClick={() => abrir("slack")}><Settings2 />{cfg ? "Gerenciar" : "Conectar"}</Button>}
      />
      <PainelDeIntegracao
        chave="slack" nome="Slack" icone={LogoSlack} descricao={DESCRICAO} estado={ativo ? "ativo" : "disponivel"}
        aoAlternarAtivo={cfg ? (v) => void alternar(v) : undefined}
        rodape={
          <>
            <Button variant="outline" onClick={fechar}>Cancelar</Button>
            <Button type="submit" form="form-slack" disabled={!diasOk || !urlOk || salvando}>{salvando ? "Salvando…" : "Salvar"}</Button>
          </>
        }
      >
        <form id="form-slack" onSubmit={(e) => void salvar(e)} className="space-y-5">
          {!cfg && <Passos passos={PASSOS} />}
          <Campo rotulo="Endereço do webhook"
            erro={url.trim() && !urlOk ? "O endereço começa com https://hooks.slack.com/" : null}
            ajuda={cfg ? "Por segurança, o endereço salvo não aparece. Deixe vazio para manter." : "Quem tem este endereço publica no canal. Depois de salvo, ele não aparece mais."}>
            <Input type="password" autoComplete="off" className="font-mono" placeholder="https://hooks.slack.com/services/…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Campo>
          <Campo rotulo="Negócio parado depois de quantos dias" erro={diasOk ? null : "Informe um número de dias."} ajuda="O resumo lista os negócios sem movimento há mais tempo que isso.">
            <Input inputMode="numeric" className="w-28" value={dias} onChange={(e) => setDias(e.target.value.trim())} />
          </Campo>
        </form>
      </PainelDeIntegracao>
    </>
  );
}
