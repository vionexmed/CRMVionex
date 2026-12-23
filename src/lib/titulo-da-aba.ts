import { useEffect } from "react";
import { getActiveNavItem } from "@/components/layout/navegacao";
import { secaoAberta } from "@/components/settings/secoes";
import { PLATAFORMA } from "@/lib/plataforma";

/** O nome da página primeiro: com várias abas abertas, é só o começo que aparece. */
export const comMarca = (texto?: string | null, marca = PLATAFORMA) => (texto?.trim() ? `${texto.trim()} · ${marca}` : marca);

const FORA_DO_MENU: Record<string, string> = {
  "/": "Entrar",
  "/entrar": "Entrar",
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
export function useTituloDaAba(texto: string | null | undefined, marca?: string) {
  useEffect(() => {
    if (!texto) return;
    const antes = document.title, meu = comMarca(texto, marca);
    document.title = meu;
    // A página pode sair DEPOIS de a seguinte já ter escrito o título dela: aí não se mexe.
    return () => { if (document.title === meu) document.title = antes; };
  }, [texto, marca]);
}
