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
import { BarraDeMensagem, ConfirmarExclusao } from "@/components/padrao";
import { TelaDaSecao } from "@/components/settings/ConfiguracoesLayout";
import { MinhaAssinatura } from "@/components/settings/MinhaAssinatura";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/contexts/AuthContext";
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
    titulo: "Sua conexão precisa ser renovada",
    explicacao:
      "A credencial do Google da empresa foi trocada. Por segurança, o Google invalida os acessos "
      + "emitidos com a credencial anterior — nada de errado aconteceu com a sua conta.",
  },
  token_revogado: {
    titulo: "O acesso da sua conta foi revogado",
    explicacao:
      "Isso acontece quando a permissão é retirada na conta Google, a senha muda, ou o acesso "
      + "fica muito tempo sem uso.",
  },
  refresh_invalido: {
    titulo: "Não conseguimos renovar o acesso",
    explicacao: "O Google recusou a renovação por um motivo que não soubemos classificar.",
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
    "A autorização demorou mais que a janela permitida. Clique em Conectar de novo — você tem 30 minutos.",
  state_assinatura:
    "O link de autorização não confere. Isso costuma ser link reaproveitado de uma tentativa antiga. Comece de novo.",
  state_formato: "O link de autorização veio incompleto. Comece de novo.",
  state_erro: "Não foi possível ler o link de autorização. Comece de novo.",
  outra_pessoa: "A autorização foi iniciada por outra pessoa. Clique em Conectar com a sua conta do CRM.",
  google_recusou: "O Google recusou a autorização.",
  parametros_invalidos: "O retorno do Google veio incompleto. Tente de novo.",
  sem_credencial:
    "A credencial do Google da empresa não está cadastrada. Peça a um administrador.",
  codigo_usado_ou_expirado:
    "O Google recusou o código de autorização (invalid_grant). Quase sempre é código já usado — acontece ao recarregar a página de retorno, voltar no navegador ou reaproveitar um link antigo. Comece de novo pelo botão Conectar, numa aba só.",
  uri_divergente:
    "O endereço de retorno cadastrado no Google Cloud não é o mesmo que o CRM usa. Um administrador precisa conferir a URI de redirecionamento autorizada.",
  credencial_recusada:
    "O Google não reconheceu a credencial da empresa. Um administrador precisa recadastrá-la em Integrações.",
  troca_de_token:
    "O Google recusou a troca do código de autorização. Se persistir, a credencial da empresa pode estar desatualizada.",
  sem_email: "Não foi possível ler o endereço da conta Google autorizada.",
  /**
   * Só acontece no fluxo do Google Ads, e a saída é específica: o Google só
   * devolve refresh token na PRIMEIRA autorização de um escopo. Reautorizar sem
   * revogar antes traz só o access_token, que expira em uma hora e não serve
   * para sincronizar depois.
   */
  sem_refresh_token:
    "O Google não devolveu a autorização de longo prazo. Isso acontece quando o acesso "
    + "já havia sido concedido antes: remova o CRM em myaccount.google.com/permissions e "
    + "autorize de novo.",
  falha_ao_salvar: "A autorização funcionou, mas não conseguimos guardar o acesso. Tente de novo.",
  erro_inesperado: "Algo deu errado ao concluir a conexão.",
};

const motivoDe = (codigo: string | null) =>
  (codigo && MOTIVO[codigo]) || {
    titulo: "Sua conexão precisa ser renovada",
    explicacao: "O acesso ao Gmail deixou de funcionar.",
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
        title: "Não foi possível conectar",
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
      toast({ title: "Não foi possível iniciar a conexão", description: mensagemErro(e), variant: "destructive" });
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
      toast({ title: "Não foi possível desconectar", description: mensagemErro(e), variant: "destructive" });
    } finally {
      setDesconectando(false);
    }
  }

  // O contador só vale para hoje, em UTC: é o `current_date` do banco que o zera.
  const enviadosHoje = conexao?.sent_today_date === new Date().toISOString().slice(0, 10) ? conexao.sent_today : 0;
  const teto = conexao?.daily_send_limit ?? 0;
  const icone = conectando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Mail aria-hidden="true" />;

  return (
    <TelaDaSecao>
      {isError ? <ErrorState titulo="Não foi possível carregar a sua conta" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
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
        ) : (
          <EmptyState icone={Mail} titulo="Nenhuma conta conectada"
            descricao="Com a sua conta ligada, você envia pelo CRM com o próprio endereço, e a conversa com cada contato fica na ficha dele. Sem ela, nada sai em seu nome."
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
