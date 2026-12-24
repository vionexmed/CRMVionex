import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "@/components/icones";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { aberturaDoAcesso, quemEntrou } from "@/components/auth/abertura";
import { AceiteDosTermos } from "@/components/auth/AceiteDosTermos";
import { AvisoDeMedicao } from "@/components/auth/AvisoDeMedicao";
import { EntrarComConta } from "@/components/auth/EntrarComConta";
import { AuthErro, AuthShell, AuthTitulo, CampoSenha } from "@/components/auth/AuthShell";
import { erroDoLink, mensagemErroAuth } from "@/lib/erro-auth";
import { contarCadastro, medicaoLigada } from "@/lib/medicao";
import { guardarOrigem, origemGuardada } from "@/lib/origem";

/** Troca o formulário na mesma tela: parece link, mas não muda de endereço. */
function LinkDeAcao({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className="rounded text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {children}
    </button>
  );
}

/**
 * Os quatro caminhos de acesso, um de cada vez.
 *
 * Eram três abas -- Entrar, Cadastrar, Link por e-mail -- com peso igual, e a
 * recuperação de senha era um link que disparava o e-mail NA HORA, usando o
 * que estivesse no campo (ou um toast "Digite seu email" se estivesse vazio).
 * Quem chega aqui quer entrar em 95% das vezes: entrar é a tela, e os outros
 * caminhos são links que trocam o formulário e sabem voltar.
 */
type Modo = "entrar" | "cadastrar" | "link" | "recuperar";
const CADASTRO = "/criar-conta";
/** Mudou o texto dos termos, muda a data: fica guardado qual deles a pessoa aceitou. */
const TERMOS_DE = "2026-12-23";

/** O cumprimento acompanha o relógio: uma aba esquecida aberta não dá bom dia à noite. */
function useAbertura() {
  const [agora, setAgora] = useState(() => new Date());
  const [nome] = useState(quemEntrou);
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(new Date()), 60_000);
    return () => window.clearInterval(relogio);
  }, []);
  return aberturaDoAcesso(agora, nome);
}

export default function Login() {
  const abertura = useAbertura();
  const { pathname } = useLocation();
  const [outro, setOutro] = useState<Modo>("entrar");
  // Criar conta tem endereço próprio: é para ele que o anúncio manda.
  const modo: Modo = pathname === CADASTRO ? "cadastrar" : outro;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(() => erroDoLink());
  /** E-mail enviado (link de acesso, recuperação ou confirmação de cadastro). */
  const [enviado, setEnviado] = useState<null | "link" | "recuperar" | "cadastro">(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  /** Com a medição ligada, a página troca por inteiro: os códigos de anúncio não entram no CRM. */
  const abrirCrm = useCallback(() => {
    if (medicaoLigada()) window.location.replace("/dashboard"); else navigate("/dashboard");
  }, [navigate]);
  // A conta que acabou de nascer ainda vai ser contada para o anúncio: quem abre o CRM é o cadastro.
  const criando = useRef(false);
  useEffect(() => {
    if (user && !criando.current) abrirCrm();
  }, [user, abrirCrm]);

  useEffect(() => guardarOrigem(), []);

  // Lido uma vez: com o motivo no endereço, recarregar mostraria o erro de novo.
  useEffect(() => {
    if (erroDoLink()) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // Trocar de caminho limpa o erro do anterior; o e-mail digitado fica.
  const irPara = (m: Modo) => {
    setErro(null);
    setEnviado(null);
    if (m === "cadastrar") { navigate(CADASTRO); return; }
    setOutro(m);
    if (pathname === CADASTRO) navigate("/");
  };

  const executar = async (acao: () => Promise<void>) => {
    setLoading(true);
    setErro(null);
    try {
      await acao();
    } catch (e: unknown) {
      setErro(mensagemErroAuth(e));
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    void executar(async () => {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      abrirCrm();
    });
  };

  const handleSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    criando.current = true;
    void executar(async () => {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim(), empresa: empresa.trim(), termos: TERMOS_DE, origem: origemGuardada() }, emailRedirectTo: window.location.origin },
      });
      if (error) throw error;
      // Para o e-mail que já tem conta, o Supabase responde como se tivesse criado, e nenhuma mensagem chega.
      if (data.user?.identities?.length === 0) throw new Error("User already registered");
      // Sem sessão, o projeto exige confirmação por e-mail.
      if (!data.session) { setEnviado("cadastro"); void contarCadastro(); return; }
      await contarCadastro();
      abrirCrm();
    }).finally(() => { criando.current = false; });
  };

  const handleMagicLink = (e: React.FormEvent) => {
    e.preventDefault();
    void executar(async () => {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        // Sem isto, um e-mail digitado errado virava conta nova, com empresa e tudo.
        options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
      });
      if (error) throw error;
      setEnviado("link");
    });
  };

  const handleRecuperar = (e: React.FormEvent) => {
    e.preventDefault();
    void executar(async () => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setEnviado("recuperar");
    });
  };

  const campoEmail = (id: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>E-mail</Label>
      <Input
        id={id}
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="voce@empresa.com.br"
        className="h-10"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoFocus={modo !== "cadastrar"}
      />
    </div>
  );

  const botao = (rotulo: string, carregando: string) => (
    <Button type="submit" className="h-10 w-full" disabled={loading}>
      {loading ? <><Loader2 aria-hidden="true" className="animate-spin" />{carregando}</> : rotulo}
    </Button>
  );

  const voltar = (
    <button type="button" onClick={() => irPara("entrar")}
      className="mb-4 inline-flex items-center gap-1.5 rounded text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />Voltar para entrar
    </button>
  );

  if (enviado) {
    const textos = {
      link: { titulo: "Confira seu e-mail", apoio: "Enviamos um link de acesso para", depois: "Abra o link neste navegador para entrar. Ele vale por uma hora." },
      recuperar: { titulo: "Confira seu e-mail", apoio: "Enviamos o link para criar uma nova senha para", depois: "Abra o link e escolha a nova senha. Se não chegar em alguns minutos, olhe a caixa de spam." },
      cadastro: { titulo: "Confirme seu e-mail", apoio: "Sua conta foi criada. Enviamos a confirmação para", depois: "Abra o link para entrar no CRM. Se não chegar em alguns minutos, olhe a caixa de spam." },
    }[enviado];
    return (
      <AuthShell>
        {voltar}
        <AuthTitulo titulo={textos.titulo} apoio={<>{textos.apoio} <strong className="font-semibold text-foreground">{email.trim()}</strong>.</>} />
        <p className="text-sm text-muted-foreground">{textos.depois}</p>
        <Button variant="outline" className="mt-6 h-10 w-full" disabled={loading}
          onClick={() => void executar(async () => {
            const para = email.trim(), emailRedirectTo = window.location.origin;
            const { error } = enviado === "link" ? await supabase.auth.signInWithOtp({ email: para, options: { emailRedirectTo, shouldCreateUser: false } })
              : enviado === "cadastro" ? await supabase.auth.resend({ type: "signup", email: para, options: { emailRedirectTo } })
              : await supabase.auth.resetPasswordForEmail(para, { redirectTo: `${window.location.origin}/reset-password` });
            if (error) throw error;
          })}>
          {loading ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}Enviar de novo
        </Button>
        <div className="mt-4"><AuthErro mensagem={erro} /></div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      {modo === "entrar" && (
        <>
          <AuthTitulo titulo={abertura.titulo} apoio={abertura.frase} />
          <form onSubmit={handleLogin} className="space-y-4">
            {campoEmail("login-email")}
            <div className="space-y-1.5">
              <Label htmlFor="login-password">Senha</Label>
              <CampoSenha id="login-password" autoComplete="current-password" value={password} onChange={setPassword} invalido={!!erro && !!password} />
              <LinkDeAcao onClick={() => irPara("recuperar")}>Esqueceu a senha?</LinkDeAcao>
            </div>
            <AuthErro mensagem={erro} />
            {botao("Entrar", "Entrando…")}
          </form>

          <EntrarComConta onErro={(e) => setErro(mensagemErroAuth(e))} />
          <Button type="button" variant="outline" className="mt-3 h-10 w-full" onClick={() => irPara("link")}>
            Entrar com link por e-mail
          </Button>
          <p className="mt-7 text-sm text-muted-foreground">
            Não tem uma conta? <LinkDeAcao onClick={() => irPara("cadastrar")}>Criar conta</LinkDeAcao>
          </p>
        </>
      )}

      {modo === "cadastrar" && (
        <>
          {voltar}
          <AuthTitulo titulo="Criar conta" apoio="Para quem vai montar o CRM da empresa. Se alguém da sua equipe já usa o CRM, peça um convite." />
          <form onSubmit={handleSignUp} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signup-name">Nome</Label>
              <Input id="signup-name" autoComplete="name" placeholder="Seu nome completo" className="h-10"
                value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="signup-company">Empresa</Label>
              <Input id="signup-company" autoComplete="organization" placeholder="Nome da empresa" className="h-10" maxLength={120}
                value={empresa} onChange={(e) => setEmpresa(e.target.value)} required />
            </div>
            {campoEmail("signup-email")}
            <div className="space-y-1.5">
              <Label htmlFor="signup-password">Senha</Label>
              <CampoSenha id="signup-password" autoComplete="new-password" placeholder="Mínimo de 6 caracteres" minLength={6}
                value={password} onChange={setPassword} invalido={!!erro} />
            </div>
            <AuthErro mensagem={erro} />
            {botao("Criar conta", "Criando conta…")}
          </form>
          <EntrarComConta onErro={(e) => setErro(mensagemErroAuth(e))} />
          <AceiteDosTermos />
          <AvisoDeMedicao />
        </>
      )}

      {modo === "link" && (
        <>
          {voltar}
          <AuthTitulo titulo="Entrar sem senha" apoio="Mandamos um link para o seu e-mail. É só abrir para entrar." />
          <form onSubmit={handleMagicLink} className="space-y-4">
            {campoEmail("magic-email")}
            <AuthErro mensagem={erro} />
            {botao("Enviar link de acesso", "Enviando…")}
          </form>
        </>
      )}

      {modo === "recuperar" && (
        <>
          {voltar}
          <AuthTitulo titulo="Recuperar senha" apoio="Informe o e-mail da conta. Enviamos um link para você criar uma nova senha." />
          <form onSubmit={handleRecuperar} className="space-y-4">
            {campoEmail("reset-email")}
            <AuthErro mensagem={erro} />
            {botao("Enviar link de recuperação", "Enviando…")}
          </form>
        </>
      )}
    </AuthShell>
  );
}
