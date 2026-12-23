import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useIaLigada } from "@/hooks/queries/useIaLigada";
import { useIsMobile } from "@/hooks/use-mobile";
import { perguntarAoAgente, type MensagemDoAgente } from "@/lib/api/agente";
import { mensagemErro } from "@/lib/erro-supabase";
import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";
import { nomeDaPagina } from "@/lib/titulo-da-aba";
import { ContextoDaConversa, ContextoDoAgente, registroDaTela, type Agente, type Andamento, type ConversaAberta } from "./agente";
import { chaveDaConversa, chaveDasConversas } from "./useConversas";

/**
 * O agente mora acima das páginas: a conversa é a mesma no painel e na página dele, e trocar de tela
 * no meio de uma resposta não a perde.
 */
export function ProvedorDoAgente({ children }: { children: ReactNode }) {
  const { user, isAdmin } = useAuth();
  const ligado = useIaLigada();
  const celular = useIsMobile();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const cache = useQueryClient();
  const chaveDoRascunho = `agente:${user?.id ?? ""}`;
  const [aberto, setAberto] = useState(false);
  const [recorte, setRecorte] = useState<string | null>(null);
  const [atual, setAtual] = useState(() => ({ id: crypto.randomUUID() as string, nova: true }));
  const [andamento, setAndamento] = useState<Andamento | null>(null);
  const [falha, setFalha] = useState<ConversaAberta["falha"]>(null);
  const [texto, setTexto] = useState(() => lerRascunho(chaveDoRascunho, ""));
  const ocupado = useRef(false);
  useEffect(() => { guardarRascunho(chaveDoRascunho, texto.trim() ? texto : null); }, [chaveDoRascunho, texto]);

  const naPagina = pathname === "/agente";
  const tela = useRef<Parameters<typeof perguntarAoAgente>[0]["tela"]>(null);
  tela.current = naPagina ? null : { pagina: nomeDaPagina(pathname, search, isAdmin), recorte, registro: registroDaTela(pathname, search) };

  const abrir = useCallback(() => { if (celular) navigate("/agente"); else setAberto(true); }, [celular, navigate]);
  const fechar = useCallback(() => setAberto(false), []);
  const agente = useMemo<Agente>(() => ({ ligado, aberto: aberto && ligado && !naPagina && !celular, abrir, fechar, mostrar: setRecorte }), [ligado, aberto, naPagina, celular, abrir, fechar]);

  const trocar = useCallback((id: string | null) => {
    setAtual((a) => (id ? (a.id === id ? a : { id, nova: false }) : { id: crypto.randomUUID(), nova: true }));
    setFalha(null);
  }, []);

  const perguntar = useCallback(async (pedido: string) => {
    const pergunta = pedido.trim(), conversa = atual.id;
    if (!pergunta || ocupado.current) return;
    ocupado.current = true;
    setTexto("");
    setFalha(null);
    setAndamento({ conversa, pergunta, passo: null, texto: "" });
    // As letras chegam em dezenas de pedaços por segundo: junta e desenha uma vez por quadro.
    let escrito = "", passo: string | null = null, quadro = 0;
    const desenhar = () => { quadro = 0; setAndamento({ conversa, pergunta, passo, texto: escrito }); };
    try {
      const resposta = await perguntarAoAgente({ conversa, pergunta, tela: tela.current }, (e) => {
        if (e.tipo === "texto") { escrito += e.texto; passo = null; } else if (e.tipo === "passo") passo = e.texto; else escrito = "";
        quadro ||= window.requestAnimationFrame(desenhar);
      });
      const minha: MensagemDoAgente = { id: crypto.randomUUID(), quem: "pessoa", texto: pergunta, acao: null, acao_estado: null, created_at: new Date().toISOString() };
      cache.setQueryData<MensagemDoAgente[]>(chaveDaConversa(conversa), (antes) => [...(antes ?? []), minha, resposta]);
      setAtual((a) => (a.id === conversa ? { id: conversa, nova: false } : a));
      void cache.invalidateQueries({ queryKey: chaveDasConversas });
    } catch (e) {
      setFalha({ conversa, motivo: mensagemErro(e) });
      // Se foi a conexão que caiu, a resposta pode estar gravada.
      void cache.invalidateQueries({ queryKey: ["agente"] });
      // A pergunta volta ao campo, se a pessoa não começou outra.
      setTexto((t) => t || pergunta);
    } finally {
      window.cancelAnimationFrame(quadro);
      setAndamento(null);
      ocupado.current = false;
    }
  }, [atual.id, cache]);

  const conversa = useMemo<ConversaAberta>(() => ({ ...atual, trocar, andamento, falha, perguntar: (t) => void perguntar(t), recorte, texto, escrever: setTexto }), [atual, trocar, andamento, falha, perguntar, recorte, texto]);
  return <ContextoDoAgente.Provider value={agente}><ContextoDaConversa.Provider value={conversa}>{children}</ContextoDaConversa.Provider></ContextoDoAgente.Provider>;
}
