import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { EVENTO_ABRIR_AGENTE } from "@/components/atalhos/atalhos";
import { Maximize2, Plus, Sparkles, X } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { useAgente, useConversaDoAgente } from "./agente";
import { Conversa } from "./Conversa";

/**
 * O agente ao lado de qualquer tela, sem sair dela. Com espaço, divide a janela com a página e a ficha
 * aberta; numa janela menor, fica por cima (o CSS decide, em `.vx-agente`).
 */
export function PainelDoAgente() {
  const { ligado, aberto, abrir, fechar } = useAgente();
  const { id, nova, trocar } = useConversaDoAgente();
  const { pathname } = useLocation();
  // Fica montado enquanto sai, para a animação de fechar.
  const [naTela, setNaTela] = useState(false);
  useEffect(() => {
    if (aberto) { setNaTela(true); return; }
    const espera = window.setTimeout(() => setNaTela(false), 140);
    return () => window.clearTimeout(espera);
  }, [aberto]);
  useEffect(() => {
    if (!ligado || pathname === "/agente") return;
    const alternar = () => (aberto ? fechar() : abrir());
    window.addEventListener(EVENTO_ABRIR_AGENTE, alternar);
    return () => window.removeEventListener(EVENTO_ABRIR_AGENTE, alternar);
  }, [ligado, aberto, abrir, fechar, pathname]);

  if (!aberto && !naTela) return null;
  return (
    <aside aria-label="Agente" data-state={aberto ? "open" : "closed"} onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) { e.stopPropagation(); fechar(); } }}
      className="vx-agente flex min-h-0 shrink-0 flex-col overflow-hidden bg-background">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-card pl-4 pr-2">
        <Sparkles aria-hidden="true" filled className="mr-1.5 h-5 w-5 text-primary" />
        <h2 className="vx-titulo-secao mr-auto">Agente</h2>
        <Button variant="ghost" size="icon" aria-label="Nova conversa" title="Nova conversa" disabled={nova} onClick={() => trocar(null)}><Plus aria-hidden="true" /></Button>
        <Button asChild variant="ghost" size="icon"><Link to={nova ? "/agente" : `/agente?conversa=${id}`} onClick={fechar} aria-label="Abrir a página do agente" title="Abrir a página do agente"><Maximize2 aria-hidden="true" /></Link></Button>
        <Button variant="ghost" size="icon" aria-label="Fechar o agente" title="Fechar" onClick={fechar}><X aria-hidden="true" /></Button>
      </header>
      <Conversa />
    </aside>
  );
}
