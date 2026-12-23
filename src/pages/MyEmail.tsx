/**
 * "Meu e-mail": cada pessoa conecta a PRÓPRIA conta do Gmail, qualquer que seja o papel.
 * A rota precisa existir de verdade: é para cá que o Google volta depois da autorização.
 */
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { AvisoDeDesligado, BarraDeMensagem, ConfirmarExclusao } from "@/components/padrao";
import { TelaDaSecao } from "@/components/settings/ConfiguracoesLayout";
import { MinhaAssinatura } from "@/components/settings/MinhaAssinatura";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { emailsKeys } from "@/hooks/queries/useEmails";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { chamarFuncao } from "@/lib/api/funcoes";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarDataHora } from "@/lib/formato";
import { concluirAutorizacao } from "@/lib/api/autorizacao";

type MinhaConexao = {
  id: string;
  email_address: string;
  is_active: boolean | null;
  last_synced_at: string | null;
  connected_at: string | null;
  daily_send_limit: number;
  sent_today: number;
  sent_today_date: string | null;
  invalid_since: string | null;
  invalid_reason: string | null;
};

/**
 * O banco guarda CÓDIGO em invalid_reason, não frase — texto em português dentro
 * de migração fica congelado. A tradução mora aqui.
 */
const MOTIVO: Record<string, { titulo: string; explicacao: string }> = {
  credenciais_trocadas: {
    titulo: "Conecte seu e-mail de novo",
    explicacao:
      "A empresa trocou a chave do Google, e por segurança todo mundo precisa entrar outra vez.",
  },
  token_revogado: {
    titulo: "O Google tirou o acesso do CRM",
    explicacao:
      "Acontece quando a senha muda, quando alguém retira a permissão ou depois de muito tempo sem usar.",
  },
  refresh_invalido: {
    titulo: "Conecte seu e-mail de novo",
    explicacao: "O Google não renovou o acesso.",
  },
};

/**
 * Motivos que o callback do OAuth devolve na URL.
 *
 * O callback NÃO renderiza página: a plataforma de Edge Functions rebaixa
 * text/html para text/plain, então o HTML aparecia como código-fonte. Ele
 * redireciona para cá com o código do motivo, e a tradução mora aqui — mesmo
 * princípio do invalid_reason.
 */
const MOTIVO_CALLBACK: Record<string, string> = {
  state_expirado:
    "Passou do tempo. Clique em Conectar de novo e termine em até 30 minutos.",
  state_assinatura:
    "Este link é de uma tentativa antiga. Clique em Conectar de novo.",
  state_formato: "O link veio incompleto. Clique em Conectar de novo.",
  state_erro: "O link não abriu direito. Clique em Conectar de novo.",
  outra_pessoa: "Outra pessoa começou esta conexão. Clique em Conectar com a sua conta do CRM.",
  google_recusou: "O Google não autorizou.",
  parametros_invalidos: "A resposta do Google veio incompleta. Tente de novo.",
  sem_credencial:
    "Falta cadastrar a chave do Google da empresa. Peça a quem administra o CRM.",
  codigo_usado_ou_expirado:
    "Esta autorização já foi usada. Clique em Conectar de novo e não recarregue a página no meio.",
  uri_divergente:
    "O endereço de retorno no Google Cloud está diferente do endereço do CRM. Peça a quem administra o CRM para conferir.",
  credencial_recusada:
    "O Google não aceitou a chave da empresa. Peça a quem administra o CRM para cadastrar outra.",
  troca_de_token:
    "O Google não concluiu a conexão. Se acontecer de novo, a chave da empresa pode estar vencida.",
  sem_email: "O Google não informou qual é o seu e-mail. Tente de novo.",
  /**
   * Só acontece no fluxo do Google Ads, e a saída é específica: o Google só
   * devolve refresh token na PRIMEIRA autorização de um escopo. Reautorizar sem
   * revogar antes traz só o access_token, que expira em uma hora e não serve
   * para sincronizar depois.
   */
  sem_refresh_token:
    "O CRM já tinha acesso a esta conta. Remova em myaccount.google.com/permissions e "
    + "conecte de novo.",
  falha_ao_salvar: "O Google autorizou, mas o acesso não foi salvo. Tente de novo.",
  erro_inesperado: "A conexão não terminou. Tente de novo.",
};

const motivoDe = (codigo: string | null) =>
  (codigo && MOTIVO[codigo]) || {
    titulo: "Conecte seu e-mail de novo",
    explicacao: "O acesso ao Gmail parou de funcionar.",
  };

export default function MyEmail() {
  const { user } = useAuth();
  const { orgId } = useOrg();
  const { toast } = useToast();
  const cache = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conectando, setConectando] = useState(false);
  const [desconectando, setDesconectando] = useState(false);

  // A chave fica sob a das conexões: o que invalida uma vale para a Caixa de e-mail também.
  const { data: conexao, isPending, isError, error, refetch } = useQuery({
    queryKey: [...emailsKeys.connections(orgId ?? ""), "minha", user?.id],
    enabled: !!orgId && !!user?.id,
    refetchOnMount: "always",
    // A RLS já restringe ao próprio usuário; o filtro é para deixar explícito.
    queryFn: async () => (await supabase
      .from("email_connections")
      .select("id, email_address, is_active, last_synced_at, connected_at, daily_send_limit, sent_today, sent_today_date, invalid_since, invalid_reason")
      .eq("org_id", orgId!).eq("user_id", user!.id).eq("scope_type", "user").eq("is_active", true)
      .maybeSingle().throwOnError()).data as MinhaConexao | null,
  });

  // Ler → agir → limpar: sem remover os parâmetros, recarregar a página
  // repetiria o aviso como se tivesse acontecido de novo.
  useEffect(() => {
    const resultado = searchParams.get("gmail");
    if (!resultado) return;

    if (resultado === "confirmar") {
      void concluirAutorizacao("gmail-oauth-callback", searchParams).then((r) => {
        if (!r) return;
        setSearchParams(r, { replace: true });
        if (orgId) void cache.invalidateQueries({ queryKey: emailsKeys.connections(orgId) });
      });
      return;
    }

    if (resultado === "conectado") {
      toast({
        title: "Gmail conectado",
        description: searchParams.get("conta") ?? undefined,
      });
    } else {
      const codigo = searchParams.get("motivo") ?? "";
      const detalhe = searchParams.get("detalhe");
      toast({
        title: "Não deu para conectar",
        description:
          (MOTIVO_CALLBACK[codigo] ?? "A conexão com o Gmail não foi concluída.")
          + (detalhe ? ` (${detalhe})` : ""),
        variant: "destructive",
      });
    }

    searchParams.delete("gmail");
    searchParams.delete("motivo");
    searchParams.delete("conta");
    searchParams.delete("detalhe");
    setSearchParams(searchParams, { replace: true });
  }, [searchParams, setSearchParams, toast, cache, orgId]);

  async function conectar() {
    setConectando(true);
    try {
      const data = await chamarFuncao<{ url?: string } | null>("gmail-oauth-start", {
        scope_type: "user", label: "Minha conta", return_to: `${window.location.origin}/settings/email`,
      });
      if (!data?.url) throw new Error("O servidor não devolveu o endereço de autorização.");
      window.location.href = data.url;
    } catch (e) {
      toast({ title: "Não deu para iniciar a conexão", description: mensagemErro(e), variant: "destructive" });
      setConectando(false);
    }
  }

  async function desconectar() {
    if (!conexao) return;
    try {
      // connection_id, não o e-mail: é o que a função exige.
      await chamarFuncao("gmail-disconnect", { connection_id: conexao.id });
      toast({ title: "Conta desconectada" });
      await cache.invalidateQueries({ queryKey: emailsKeys.connections(orgId!) });
    } catch (e) {
      toast({ title: "Não deu para desconectar", description: mensagemErro(e), variant: "destructive" });
    } finally {
      setDesconectando(false);
    }
  }

  // O contador só vale para hoje, em UTC: é o `current_date` do banco que o zera.
  const enviadosHoje = conexao?.sent_today_date === new Date().toISOString().slice(0, 10) ? conexao.sent_today : 0;
  const desligado = useRecursoDesligado("email");
  const teto = conexao?.daily_send_limit ?? 0;
  const icone = conectando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Mail aria-hidden="true" />;

  return (
    <TelaDaSecao>
      {desligado && <AvisoDeDesligado recurso="email" />}
      {isError ? <ErrorState titulo="Não deu para carregar a sua conta" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
        : isPending ? <LoadingState linhas={3} />
        : conexao ? (
          <>
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
                <div className="min-w-0 space-y-1">
                  <CardTitle data-traco className="break-words">{conexao.email_address}</CardTitle>
                  <CardDescription>{conexao.last_synced_at ? `Sincronizada em ${formatarDataHora(conexao.last_synced_at)}` : "Ainda não sincronizada"}</CardDescription>
                </div>
                <SeloComPonto tom={conexao.invalid_since ? "perigo" : "sucesso"}>{conexao.invalid_since ? "Sem acesso" : "Conectada"}</SeloComPonto>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Sem isto, conexão morta aparecia como conectada e o e-mail simplesmente não saía. */}
                {conexao.invalid_since && (
                  <BarraDeMensagem tom="perigo" acao={<Button size="sm" onClick={() => void conectar()} disabled={conectando} className="mr-1">Reconectar</Button>}>
                    <strong className="font-semibold">{motivoDe(conexao.invalid_reason).titulo}.</strong> {motivoDe(conexao.invalid_reason).explicacao} Desde{" "}
                    {formatarDataHora(conexao.invalid_since)}, nenhum e-mail seu sai pelo CRM.
                  </BarraDeMensagem>
                )}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>Enviados hoje</span>
                    <span className="tabular-nums text-muted-foreground">{enviadosHoje} de {teto}</span>
                  </div>
                  <Progress value={teto > 0 ? Math.min(100, (enviadosHoje / teto) * 100) : 0} aria-label="Enviados hoje" className="h-1.5" />
                  <p className="text-xs text-muted-foreground">O limite evita que o Gmail trate o seu endereço como spam.</p>
                </div>
                <Button variant="outline" onClick={() => setDesconectando(true)}>Desconectar</Button>
              </CardContent>
            </Card>
            {/* A assinatura é gravada na conexão: sem conta não há onde guardar. */}
            <MinhaAssinatura connectionId={conexao.id} emailDaConta={conexao.email_address} />
          </>
        ) : !desligado && (
          <EmptyState icone={Mail} titulo="Nenhuma conta conectada"
            descricao="Você manda e-mail pelo CRM com o seu próprio endereço, e a conversa fica na ficha de cada contato."
            acao={<Button onClick={() => void conectar()} disabled={conectando}>{icone}Conectar meu Gmail</Button>} />
        )}

      <p className="text-sm text-muted-foreground">
        As conversas com contatos do CRM ficam visíveis para a equipe, na ficha do contato e no Atendimento. Só você envia por este endereço.
      </p>

      <ConfirmarExclusao aberto={desconectando} titulo="Desconectar o seu e-mail?" rotulo="Desconectar" onConfirmar={desconectar} onFechar={() => setDesconectando(false)}>
        {conexao?.email_address} para de enviar e receber pelo CRM. As conversas já registradas continuam nas fichas.
      </ConfirmarExclusao>
    </TelaDaSecao>
  );
}
