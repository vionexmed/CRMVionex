import { lazy, Suspense } from "react";
import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { BrowserRouter, Route, Routes, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ConfiguracoesLayout } from "@/components/settings/ConfiguracoesLayout";
import { CommunicationLayout, LegacyChannelRedirect } from "@/components/layout/CommunicationLayout";
import { RequireAdmin } from "@/components/layout/RequireAdmin";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineDetector } from "@/components/OfflineDetector";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
import AcceptInvite from "./pages/AcceptInvite";
import NotFound from "./pages/NotFound";
import { mensagemErro } from "@/lib/erro-supabase";
import { PAGINAS } from "@/paginas";

const TRAVA_RECARGA = "chunk_reload";

/**
 * Marca que já recarregamos, e devolve se ESTA chamada pode recarregar.
 *
 * Sem storage (navegação privada, cookies bloqueados) não há como impedir laço
 * de recarga — aí é melhor mostrar o erro do que recarregar para sempre.
 */
function podeRecarregar(): boolean {
  try {
    if (sessionStorage.getItem(TRAVA_RECARGA)) return false;
    sessionStorage.setItem(TRAVA_RECARGA, "1");
    return true;
  } catch {
    return false;
  }
}

/** Storage indisponível não pode transformar carregamento bom em falha. */
function liberaRecarga(): void {
  try {
    sessionStorage.removeItem(TRAVA_RECARGA);
  } catch {
    /* nada a limpar */
  }
}

/**
 * Wrapper para lazy() que detecta falha de chunk (erro de MIME type após novo
 * deploy) e força reload automático para buscar os novos arquivos.
 *
 * O chunk some porque o nome carrega hash do conteúdo: a aba aberta pede o
 * arquivo do deploy anterior, que não existe mais. E o rewrite do vercel.json
 * manda TUDO para o index.html, então o pedido volta 200 com HTML em vez de
 * 404 — daí a mensagem "'text/html' is not a valid JavaScript MIME type".
 *
 * A trava só serve para não recarregar em laço quando o chunk realmente não
 * existe. Ela PRECISA ser liberada quando um chunk carrega: antes ficava
 * ligada para o resto da sessão, então a recuperação valia uma vez só e o
 * deploy seguinte caía no ErrorBoundary.
 */
function lazyChunk<T extends React.ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(() =>
    factory()
      .then((mod) => {
        liberaRecarga();
        return mod;
      })
      .catch((err: unknown) => {
        const msg = mensagemErro(err);
        if (
          msg.includes("mime") ||
          msg.includes("MIME") ||
          msg.includes("Failed to fetch") ||
          msg.includes("Loading chunk") ||
          msg.includes("dynamically imported module") ||
          // O Safari diz a mesma coisa com outras palavras.
          msg.includes("Importing a module script failed") ||
          msg.includes("Unable to preload CSS")
        ) {
          if (podeRecarregar()) window.location.reload();
        }
        throw err;
      })
  );
}

// Route-based code splitting (lazyChunk auto-reloads on MIME type errors after deploy)
const Dashboard        = lazyChunk(PAGINAS.Dashboard);
const Contacts         = lazyChunk(PAGINAS.Contacts);
const Companies        = lazyChunk(PAGINAS.Companies);
const Produtos         = lazyChunk(PAGINAS.Produtos);
const Orcamentos       = lazyChunk(PAGINAS.Orcamentos);
const OrcamentoPublico = lazyChunk(() => import("./pages/OrcamentoPublico"));
const Deals            = lazyChunk(PAGINAS.Deals);
const DealDetail       = lazyChunk(PAGINAS.DealDetail);
const Activities       = lazyChunk(PAGINAS.Activities);
const Inbox            = lazyChunk(() => import("./pages/Inbox"));
const MyEmail          = lazyChunk(() => import("./pages/MyEmail"));
const Atendimento      = lazyChunk(PAGINAS.Atendimento);
const Reports          = lazyChunk(PAGINAS.Reports);
const Settings         = lazyChunk(() => import("./pages/Settings"));
const Integrations     = lazyChunk(() => import("./pages/Integrations"));
const SecuritySettings = lazyChunk(() => import("./pages/SecuritySettings"));
const Team             = lazyChunk(() => import("./pages/Team"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
    },
  },
  // Rede de segurança: nenhuma mutation falha em silêncio.
  // Telas que já tratam o erro exibem seu próprio toast; este cobre o resto.
  mutationCache: new MutationCache({
    onError: (error, _vars, _ctx, mutation) => {
      if (mutation.options.onError) return; // já tratado localmente
      toast({
        title: "Erro ao salvar",
        description: mensagemErro(error),
        variant: "destructive",
      });
    },
  }),
});

/** O contorno de uma página: título, barra e linhas. Um giro no meio da tela parecia travamento. */
function RouteLoader() {
  return (
    <div role="status" aria-label="Carregando a página" className="vx-espera mx-auto w-full max-w-[90rem] space-y-6 p-4 md:p-0">
      <div className="vx-shimmer h-8 w-48 rounded-md" />
      <div className="vx-shimmer h-9 w-80 max-w-full rounded-md" />
      <div className="space-y-px">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="vx-shimmer h-row rounded-md" />)}</div>
    </div>
  );
}

/**
 * `chave`: a proteção é a MESMA de uma rota para outra (mesmo componente, mesmo lugar). Sem
 * zerar ao trocar de tela, um erro numa página deixava todas as outras em "Algo deu errado".
 */
function SuspenseRoute({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary chave={pathname}>
      <Suspense fallback={<RouteLoader />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
      <TooltipProvider>
        <Toaster />
        <OfflineDetector />
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<Login />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/accept-invite" element={<AcceptInvite />} />
              {/*
                PÚBLICA, e é o ponto: quem abre é o cliente, que não tem conta.
                Fora do ProtectedRoute e sem a casca do CRM -- barra lateral e
                menu da conta só criariam portas fechadas para ele.

                A leitura e a decisão passam pela edge function
                `orcamento-publico` (verify_jwt = false), com service_role. A
                tabela segue fechada por RLS.
              */}
              <Route path="/o/:token" element={<SuspenseRoute><OrcamentoPublico /></SuspenseRoute>} />
              {/* `/setup` era uma SEGUNDA implementação do wizard de
                  onboarding: os mesmos passos, chamando as mesmas edge
                  functions, mas sem ler o que já está configurado e sem gravar
                  progresso -- estritamente mais fraca. E nada no produto
                  apontava para ela: só se chegava digitando a URL.

                  Vira redirecionamento para o wizard de verdade. O caminho
                  continua atendendo quem o tenha salvo. */}
              <Route path="/setup" element={<Navigate to="/dashboard?configurar=1" replace />} />
              
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<SuspenseRoute><Dashboard /></SuspenseRoute>} />
                {/* A tela saiu; o link salvo não quebra. Vira o filtro por
                    estágio em Contatos, que é o que ela mostrava. */}
                <Route path="/leads" element={<Navigate to="/contacts?estagio=lead" replace />} />
                <Route path="/contacts" element={<SuspenseRoute><Contacts /></SuspenseRoute>} />
                <Route path="/companies" element={<SuspenseRoute><Companies /></SuspenseRoute>} />
                <Route path="/produtos" element={<SuspenseRoute><Produtos /></SuspenseRoute>} />
                <Route path="/orcamentos" element={<SuspenseRoute><Orcamentos /></SuspenseRoute>} />
                <Route path="/deals" element={<SuspenseRoute><Deals /></SuspenseRoute>} />
                <Route path="/deals/:id" element={<SuspenseRoute><DealDetail /></SuspenseRoute>} />
                <Route path="/activities" element={<SuspenseRoute><Activities /></SuspenseRoute>} />
                {/* `/tasks` era uma tela inteira que fazia `useActivities("task")`
                    -- a mesma consulta de Atividades com o tipo fixo, e 500
                    linhas próprias para exibi-la. Vira redirecionamento, e não
                    some: link salvo e favorito continuam chegando ao mesmo
                    lugar. `replace` para o botão Voltar não cair de novo aqui. */}
                <Route path="/tasks" element={<Navigate to="/activities?tipo=task" replace />} />
                <Route path="/reports" element={<SuspenseRoute><Reports /></SuspenseRoute>} />

                {/* UMA tela para os três canais (Atendimento). Eram três
                    destinos, e quem atende tinha de adivinhar em qual deles a
                    conversa estava. As rotas antigas de canal -- as de antes e as
                    `/comunicacao/*` viram redirecionamento COM O
                    FILTRO já aplicado e preservando `?thread=`/`#`: link salvo e
                    favorito continuam chegando à mesma conversa. `replace` para o
                    botão Voltar não cair de novo aqui. */}
                <Route path="/conversations" element={<LegacyChannelRedirect to="/atendimento" canal="whatsapp" />} />
                <Route path="/instagram" element={<LegacyChannelRedirect to="/atendimento" canal="instagram" />} />
                <Route path="/comunicacao" element={<LegacyChannelRedirect to="/atendimento" />} />
                <Route path="/comunicacao/whatsapp" element={<LegacyChannelRedirect to="/atendimento" canal="whatsapp" />} />
                <Route path="/comunicacao/instagram" element={<LegacyChannelRedirect to="/atendimento" canal="instagram" />} />
                <Route path="/comunicacao/email" element={<LegacyChannelRedirect to="/inbox" />} />
                <Route element={<CommunicationLayout />}>
                  <Route path="/atendimento" element={<SuspenseRoute><Atendimento /></SuspenseRoute>} />
                  {/* A CAIXA COMPLETA FICA, e não é teimosia: `/inbox` tem pastas
                      do Gmail, rótulos, spam, lixeira, adiar e anexos -- gestão de
                      caixa, que não cabe numa lista de conversas e que virar
                      redirecionamento APAGARIA. Saiu da barra lateral; o cabeçalho
                      de Atendimento leva até ela, e o link salvo continua valendo. */}
                  <Route path="/inbox" element={<SuspenseRoute><Inbox /></SuspenseRoute>} />
                </Route>

                {/* Marketing virou aba de Relatórios; o link antigo continua chegando. */}
                <Route path="/marketing/*" element={<Navigate to="/reports?aba=marketing" replace />} />

                {/* As Configurações são UMA tela com o menu das seções à esquerda; os endereços
                    seguem separados porque a autorização do Google e a do Instagram voltam
                    para `/settings/email` e `/settings/integrations`. O que cada papel vê está
                    em `components/settings/secoes.ts`. */}
                <Route element={<ConfiguracoesLayout />}>
                  <Route path="/settings" element={<SuspenseRoute><Settings /></SuspenseRoute>} />
                  <Route path="/settings/email" element={<SuspenseRoute><MyEmail /></SuspenseRoute>} />
                  <Route path="/settings/security" element={<SuspenseRoute><SecuritySettings /></SuspenseRoute>} />
                  <Route path="/team" element={<SuspenseRoute><Team /></SuspenseRoute>} />
                  <Route element={<RequireAdmin />}>
                    <Route path="/settings/integrations" element={<SuspenseRoute><Integrations /></SuspenseRoute>} />
                  </Route>
                </Route>
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
