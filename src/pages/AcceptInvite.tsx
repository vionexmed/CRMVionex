import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "@/components/icones";
import { AceiteDosTermos } from "@/components/auth/AceiteDosTermos";
import { AuthShell, AuthTitulo, CampoSenha } from "@/components/auth/AuthShell";
import { useToast } from "@/hooks/use-toast";
import { erroDoLink, mensagemErroAuth } from "@/lib/erro-auth";
import { mensagemErro } from "@/lib/erro-supabase";

/** O motivo do Supabase vem em inglês e não muda o que fazer: a saída é sempre um convite novo. */
const LINK_SEM_VALOR = "Este link não vale mais. Cada convite serve uma vez e expira: peça um novo a quem convidou você.";

/**
 * Página de aceite de convite. O convidado chega aqui autenticado pelo
 * magic link do convite (redirectTo do invite-member) e define nome + senha
 * antes de entrar no CRM. A org e o papel já foram atribuídos pelo trigger
 * handle_new_user a partir do convite.
 */
export default function AcceptInvite() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const navigate = useNavigate();
  const { toast } = useToast();

  const [erro, setErro] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  /** Empresa que convidou, quando aceitar significa sair da que a pessoa acabou de criar. */
  const [mudarPara, setMudarPara] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    let tentativas = 0;
    // 15 × 400ms = 6s. Antes o laço era infinito: quando a sessão não vinha
    // (link expirado, já usado, domínio fora da lista do Supabase), a pessoa
    // ficava olhando um spinner para sempre, sem nenhuma explicação. Era o que
    // fazia o convite "não funcionar" sem deixar pista.
    const MAX = 15;

    const check = async () => {
      if (cancelado) return;

      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        // O Supabase entrega a credencial de duas formas, dependendo do fluxo:
        // no HASH (#access_token=..., fluxo implícito) ou na QUERY (?code=...,
        // fluxo PKCE). Antes só o hash era reconhecido, então um link com
        // ?code= mandava a pessoa direto para o login — clicava no convite e
        // caía na tela de entrada.
        const hash = window.location.hash;
        const code = new URLSearchParams(window.location.search).get("code");
        if (erroDoLink()) {
          setErro(LINK_SEM_VALOR);
          setChecking(false);
          return;
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setErro(/fetch|network/i.test(error.message) ? mensagemErroAuth(error) : LINK_SEM_VALOR);
            setChecking(false);
            return;
          }
          // Sessão criada; recomeça para seguir o fluxo normal.
          setTimeout(check, 50);
          return;
        }

        if (!hash.includes("access_token")) {
          setErro(LINK_SEM_VALOR);
          setChecking(false);
          return;
        }

        if (++tentativas >= MAX) {
          setErro(LINK_SEM_VALOR);
          setChecking(false);
          return;
        }

        setTimeout(check, 400);
        return;
      }

      setEmail(session.user.email ?? null);

      // Garante organização e papel do convite. Cobre o caso de quem JÁ tinha
      // conta: aí o trigger handle_new_user não roda, porque ele só dispara na
      // criação do usuário.
      let motivo: string | null = null;
      try {
        const r = await supabase.rpc("claim_pending_invitation");
        const d = r.data as { claimed?: boolean; reason?: string; empresa?: string } | null;
        if (d && d.claimed === false) motivo = d.reason ?? null;
        if (motivo === "precisa_confirmar") {
          setMudarPara(d?.empresa || "outra empresa");
          setChecking(false);
          return;
        }
      } catch {
        // Função ausente no banco: segue, porque quem não tinha conta já foi
        // colocado na organização pelo trigger.
      }

      if (motivo === "user_already_in_active_org") {
        setErro(
          "Este e-mail já é de outra empresa no CRM. Use outro e-mail ou peça para sair dela primeiro.",
        );
        setChecking(false);
        return;
      }

      // Sem organização, o CRM não tem o que mostrar. Melhor dizer aqui.
      const { data: perfil } = await supabase
        .from("profiles").select("org_id").eq("id", session.user.id).maybeSingle();

      if (!perfil?.org_id) {
        setErro(
          "Você entrou, mas a conta não ficou ligada a nenhuma empresa. " +
          "O convite deve ter vencido. Peça um novo.",
        );
        setChecking(false);
        return;
      }

      const metaName = (session.user.user_metadata as Record<string, string> | null)?.full_name;
      if (metaName) setName(metaName);
      setChecking(false);
    };

    check();
    return () => { cancelado = true; };
  }, [navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data: { user }, error } = await supabase.auth.updateUser({
        password,
        data: { full_name: name },
      });
      if (error) throw error;
      if (user) {
        await supabase.from("profiles").update({ name }).eq("id", user.id);
      }
      toast({ title: "Bem-vindo(a)!", description: "Sua conta está pronta." });
      navigate("/dashboard");
    } catch (err: unknown) {
      toast({
        title: "Erro ao concluir cadastro",
        description: mensagemErro(err),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (erro) {
    return (
      <AuthShell>
        <AuthTitulo titulo="Não deu para abrir o convite" apoio={erro} />
        <Button variant="outline" className="h-10 w-full" onClick={() => navigate("/")}>
          Ir para a tela de entrada
        </Button>
      </AuthShell>
    );
  }

  const mudarDeEmpresa = async () => {
    setLoading(true);
    const { error } = await supabase.rpc("claim_pending_invitation", { _mudar_de_empresa: true });
    if (error) {
      toast({ title: "Não deu para entrar na empresa", description: mensagemErro(error), variant: "destructive" });
      setLoading(false);
      return;
    }
    // Recarrega: empresa e papel mudaram, e tudo o que está em memória é da anterior.
    window.location.assign("/dashboard");
  };

  if (mudarPara) {
    return (
      <AuthShell>
        <AuthTitulo titulo={`Entrar em ${mudarPara}?`} apoio="A empresa que você criou ainda está vazia e será excluída. Não dá para desfazer." />
        <div className="space-y-2">
          <Button className="h-10 w-full" disabled={loading} onClick={() => void mudarDeEmpresa()}>{loading ? "Entrando…" : `Entrar em ${mudarPara}`}</Button>
          <Button variant="outline" className="h-10 w-full" disabled={loading} onClick={() => navigate("/dashboard")}>Ficar na minha empresa</Button>
        </div>
      </AuthShell>
    );
  }

  if (checking) {
    return (
      <AuthShell>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />Abrindo seu convite…
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <AuthTitulo
        titulo="Boas-vindas ao CRM"
        apoio={<>Defina seu nome e uma senha para concluir o acesso{email && <> como <strong className="font-semibold text-foreground">{email}</strong></>}.</>}
      />
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="invite-name">Nome completo</Label>
          <Input
            id="invite-name"
            autoComplete="name"
            placeholder="Como sua equipe vai ver você"
            className="h-10"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="invite-password">Senha</Label>
          <CampoSenha id="invite-password" autoComplete="new-password" placeholder="Mínimo de 6 caracteres" minLength={6}
            value={password} onChange={setPassword} />
        </div>
        <Button type="submit" className="h-10 w-full" disabled={loading}>
          {loading ? <><Loader2 aria-hidden="true" className="animate-spin" />Salvando…</> : "Entrar no CRM"}
        </Button>
      </form>
      <AceiteDosTermos />
    </AuthShell>
  );
}
