import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinhaDeConexao } from "@/components/crm/LinhaDeConexao";
import type { DadosDoWhatsapp } from "@/components/crm/WhatsAppCard";
import { ShieldCheck, Smartphone } from "@/components/icones";
import { LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { LinkExterno, Passos } from "@/components/integrations/Passos";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem, Campo, ConfirmarExclusao } from "@/components/padrao";
import { EscolhaEmCartoes } from "@/components/padrao/EscolhaEmCartoes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { integracoesKey } from "@/hooks/queries/useIntegracoes";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { chamarFuncao } from "@/lib/api/funcoes";
import { formatarTelefone } from "@/lib/contato-formato";
import { mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";
import { enderecoPublico } from "@/lib/endereco-publico";

type NumeroDaMeta = { id: string; telefone: string | null; nome: string | null; qualidade: string | null };
type Saida = "numero" | "conta";

const QUALIDADE: Record<string, string> = { GREEN: "qualidade alta", YELLOW: "qualidade média", RED: "qualidade baixa" };
const enderecoDoWebhook = (contaId: string) =>
  `${enderecoPublico("whatsapp-webhook")}?conta=${contaId}`;

/**
 * A API oficial da Meta, dentro da gaveta do WhatsApp. Só quem administra chega aqui.
 *
 * Cada empresa cadastra a PRÓPRIA conta, o próprio token e a chave do próprio app. Os dois
 * segredos vão para o servidor, que confere com a Meta antes de gravar, e não voltam: nada
 * é escrito daqui direto no banco.
 */
export function WhatsAppOfficialCard({ dados, reler }: { dados: DadosDoWhatsapp; reler: () => Promise<unknown> }) {
  const { conta, numero, antiga } = dados;
  const agir = useAcao();
  const { toast } = useToast();
  const [trocando, setTrocando] = useState(false);
  const [saindo, setSaindo] = useState<Saida | null>(null);
  const [sincronizando, setSincronizando] = useState(false);

  const sincronizar = async () => {
    setSincronizando(true);
    try {
      const r = await chamarFuncao<{ templates_synced?: number }>("whatsapp-templates-sync");
      const n = r?.templates_synced ?? 0;
      toast({ title: "Tudo certo com a Meta", description: `${n} ${pluralizar(n, "modelo de mensagem", "modelos de mensagem")}.` });
    } catch (e) {
      toast({ title: "A Meta recusou", description: mensagemErro(e), variant: "destructive" });
    }
    setSincronizando(false);
    void reler();
  };
  const desconectar = async () => {
    const ok = await agir(
      () => saindo === "numero" ? chamarFuncao("whatsapp-disconnect", { connection_id: numero!.id }) : chamarFuncao("whatsapp-waba-setup", { remover: true }),
      { ok: "WhatsApp desconectado", erro: "Não foi possível desconectar" },
    );
    if (!ok) return;
    setSaindo(null);
    void reler();
  };
  const confirmacao = (
    <ConfirmarExclusao aberto={saindo !== null} rotulo="Desconectar" onConfirmar={desconectar} onFechar={() => setSaindo(null)}
      titulo={saindo === "conta" ? "Desconectar a conta da Meta?" : "Desconectar o WhatsApp da empresa?"}>
      A equipe toda para de enviar e receber por este número. O histórico das conversas continua aqui.
    </ConfirmarExclusao>
  );

  if (!conta) {
    return (
      <div className="space-y-5">
        {antiga && (
          <>
            <LinhaDeConexao icone={Smartphone} titulo={antiga.display_phone_number ? formatarTelefone(antiga.display_phone_number) : "Número conectado"} detalhe={antiga.verified_name}>
              <Button variant="outline" size="sm" onClick={() => setSaindo("conta")}>Desconectar</Button>
            </LinhaDeConexao>
            <BarraDeMensagem tom="atencao">
              Este número usa o token guardado no servidor, comum a todas as empresas. Cadastre abaixo o token da sua para ela ter o próprio acesso.
            </BarraDeMensagem>
          </>
        )}
        <FormularioDaConta contaAtual={antiga?.waba_id ?? ""} aoSalvar={reler} />
        {confirmacao}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {numero ? (
        <LinhaDeConexao icone={Smartphone} titulo={numero.display_phone_number ? formatarTelefone(numero.display_phone_number) : "Número da empresa"} detalhe={numero.verified_name}>
          <Button variant="outline" size="sm" onClick={() => setSaindo("numero")}>Desconectar</Button>
        </LinhaDeConexao>
      ) : (
        <EscolherNumero reler={reler} />
      )}

      <section className="space-y-3">
        <div>
          <h3 className="vx-titulo-item">Recebimento de mensagens</h3>
          <p className="mt-1 text-sm text-muted-foreground">No app da Meta, em WhatsApp, Configuração, cole os dois valores e assine o campo <strong className="font-semibold">messages</strong>. Eles são só da sua empresa.</p>
        </div>
        {[["URL de callback", enderecoDoWebhook(conta.id)], ["Token de verificação", conta.webhook_verify_token]].map(([rotulo, valor]) => (
          <div key={rotulo} className="space-y-1">
            <p className="text-sm font-medium">{rotulo}</p>
            <LinhaParaCopiar texto={valor} oQue={rotulo} />
          </div>
        ))}
      </section>

      <section className="space-y-3 border-t border-border pt-5">
        <LinhaDeConexao icone={ShieldCheck} titulo="Conta da Meta" detalhe={conta.waba_id}>
          <Button variant="outline" size="sm" onClick={() => setSaindo("conta")}>Desconectar conta</Button>
        </LinhaDeConexao>
        {!trocando && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={sincronizando} onClick={() => void sincronizar()}>{sincronizando ? "Sincronizando…" : "Sincronizar modelos"}</Button>
            <Button variant="outline" size="sm" onClick={() => setTrocando(true)}>Trocar token</Button>
          </div>
        )}
        {trocando && <FormularioDaConta contaAtual={conta.waba_id ?? ""} trocando aoCancelar={() => setTrocando(false)} aoSalvar={() => { setTrocando(false); return reler(); }} />}
      </section>
      {confirmacao}
    </div>
  );
}

function FormularioDaConta({ contaAtual, trocando = false, aoSalvar, aoCancelar }: {
  contaAtual: string;
  /** A chave do app já está guardada: só muda quem quiser. */
  trocando?: boolean;
  aoSalvar: () => Promise<unknown>;
  aoCancelar?: () => void;
}) {
  const agir = useAcao();
  const [conta, setConta] = useState(contaAtual);
  const [token, setToken] = useState("");
  const [chave, setChave] = useState("");
  const [salvando, setSalvando] = useState(false);
  const completo = !!conta.trim() && !!token.trim() && (trocando || !!chave.trim());

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!completo || salvando) return;
    setSalvando(true);
    const ok = await agir(
      () => chamarFuncao("whatsapp-waba-setup", { provider: "meta", waba_id: conta.trim(), access_token: token.trim(), ...(chave.trim() ? { app_secret: chave.trim() } : {}) }),
      { ok: "Conta conferida com a Meta", detalhe: trocando ? undefined : "Agora escolha o número da empresa.", erro: "A Meta recusou" },
    );
    setSalvando(false);
    if (ok) void aoSalvar();
  };

  return (
    <form onSubmit={(e) => void salvar(e)} className="space-y-4">
      {!trocando && (
        <Passos passos={[
          { titulo: "Crie o app na Meta", detalhe: <>Em <LinkExterno href="https://developers.facebook.com/apps">developers.facebook.com/apps</LinkExterno>, crie ou escolha um app e adicione o produto WhatsApp.</> },
          { titulo: "Gere um token permanente", detalhe: <>Com as permissões <code className="text-xs">whatsapp_business_messaging</code> e <code className="text-xs">whatsapp_business_management</code>.</> },
          { titulo: "Cole os três valores", detalhe: "O ID da conta fica na página do WhatsApp; a chave secreta, em Configurações do app, Básico." },
        ]} />
      )}
      <Campo rotulo="ID da conta do WhatsApp Business">
        <Input autoComplete="off" inputMode="numeric" className="font-mono" placeholder="987654321098765" value={conta} onChange={(e) => setConta(e.target.value)} />
      </Campo>
      <Campo rotulo="Token permanente" ajuda="Conferido com a Meta antes de salvar. Depois disso, não aparece mais.">
        <Input type="password" autoComplete="off" className="font-mono" placeholder="EAAG…" value={token} onChange={(e) => setToken(e.target.value)} />
      </Campo>
      <Campo rotulo="Chave secreta do app" ajuda={trocando ? "Deixe em branco para manter a atual." : "Prova que as mensagens recebidas vieram da Meta."}>
        <Input type="password" autoComplete="off" className="font-mono" value={chave} onChange={(e) => setChave(e.target.value)} />
      </Campo>
      <div className="flex justify-end gap-2">
        {aoCancelar && <Button type="button" variant="outline" onClick={aoCancelar}>Cancelar</Button>}
        <Button type="submit" disabled={!completo || salvando}>{salvando ? "Conferindo…" : trocando ? "Salvar" : "Conectar conta"}</Button>
      </div>
    </form>
  );
}

function EscolherNumero({ reler }: { reler: () => Promise<unknown> }) {
  const { orgId } = useOrg();
  const agir = useAcao();
  const [escolhido, setEscolhido] = useState("");
  const [salvando, setSalvando] = useState(false);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: [...integracoesKey(orgId ?? ""), "whatsapp-numeros"],
    enabled: !!orgId,
    retry: false,
    queryFn: () => chamarFuncao<{ numeros: NumeroDaMeta[] }>("whatsapp-numbers"),
    select: (d) => d.numeros,
  });
  const numero = escolhido || (data?.length === 1 ? data[0].id : "");

  const usar = async () => {
    setSalvando(true);
    const ok = await agir(() => chamarFuncao("whatsapp-claim", { phone_number_id: numero }), { ok: "WhatsApp da empresa conectado", detalhe: "A equipe já atende por ele.", erro: "Não foi possível conectar" });
    setSalvando(false);
    if (ok) void reler();
  };

  if (isPending) return <LoadingState linhas={2} />;
  if (error) return <ErrorState descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />;
  if (!data?.length) return <BarraDeMensagem tom="atencao">Esta conta da Meta ainda não tem número. Cadastre um no app e volte aqui.</BarraDeMensagem>;
  return (
    <section className="space-y-3">
      <h3 className="vx-titulo-item">Qual número a equipe vai usar?</h3>
      <EscolhaEmCartoes rotulo="Número da empresa" valor={numero} onChange={setEscolhido}
        opcoes={data.map((n) => ({
          valor: n.id,
          rotulo: n.telefone ? formatarTelefone(n.telefone) : n.id,
          descricao: [n.nome, QUALIDADE[n.qualidade ?? ""]].filter(Boolean).join(", ") || undefined,
        }))} />
      <div className="flex justify-end"><Button disabled={!numero || salvando} onClick={() => void usar()}>{salvando ? "Conectando…" : "Usar este número"}</Button></div>
    </section>
  );
}
