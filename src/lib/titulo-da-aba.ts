import { useEffect } from "react";
import { getActiveNavItem } from "@/components/layout/navegacao";
import { secaoAberta } from "@/components/settings/secoes";
import { PLATAFORMA } from "@/lib/plataforma";

/** Só o nome da página: com várias abas abertas, é o que cabe, e o ícone já diz de quem é. */
export const tituloDaAba = (texto?: string | null) => texto?.trim() || PLATAFORMA;

const FORA_DO_MENU: Record<string, string> = {
  "/": PLATAFORMA,
  "/entrar": PLATAFORMA,
  "/criar-conta": "Criar conta",
  "/termos": "Termos de uso",
  "/privacidade": "Privacidade",
  "/reset-password": "Nova senha",
  "/accept-invite": "Convite",
  "/inbox": "Caixa de e-mail",
  "/atendimento/fluxo": "Fluxo automático",
  "/atendimento/fluxo/instagram": "Fluxos do Instagram",
};

/** O que a aba do navegador mostra em cada endereço. Usa os mesmos nomes do menu e das Configurações. */
export function nomeDaPagina(pathname: string, busca: string, isAdmin: boolean): string {
  const rota = pathname.replace(/\/+$/, "") || "/";
  if (FORA_DO_MENU[rota]) return FORA_DO_MENU[rota];
  if (rota.startsWith("/o/")) return "Orçamento";
  if (rota.startsWith("/deals/")) return "Negócio";
  if (rota.startsWith("/atendimento/fluxo/instagram/")) return "Fluxo do Instagram";
  if (rota === "/team" || rota === "/settings" || rota.startsWith("/settings/")) return secaoAberta(rota, new URLSearchParams(busca).get("aba"), isAdmin).rotulo;
  return getActiveNavItem(rota)?.label ?? "Página não encontrada";
}

/** Para a página cujo nome é um dado (o negócio, o orçamento). Ao sair, volta o nome do endereço. */
export function useTituloDaAba(texto: string | null | undefined) {
  useEffect(() => {
    if (!texto) return;
    const antes = document.title, meu = tituloDaAba(texto);
    document.title = meu;
    // A página pode sair DEPOIS de a seguinte já ter escrito o título dela: aí não se mexe.
    return () => { if (document.title === meu) document.title = antes; };
  }, [texto]);
}
