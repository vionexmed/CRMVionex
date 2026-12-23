import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { nomeDaPagina, tituloDaAba } from "@/lib/titulo-da-aba";

/** O título da aba do navegador. Vem antes das rotas: a página que tem nome próprio escreve por cima. */
export function TituloDaAba(): null {
  const { pathname, search } = useLocation();
  const { isAdmin } = useAuth();
  const titulo = tituloDaAba(nomeDaPagina(pathname, search, isAdmin));
  useEffect(() => { document.title = titulo; }, [titulo]);
  return null;
}
