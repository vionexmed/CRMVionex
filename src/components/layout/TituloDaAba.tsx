import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useMarca } from "@/hooks/useMarca";
import { comMarca, nomeDaPagina } from "@/lib/titulo-da-aba";

/** O título da aba do navegador. Vem antes das rotas: a página que tem nome próprio escreve por cima. */
export function TituloDaAba(): null {
  const { pathname, search } = useLocation();
  const { isAdmin, profile } = useAuth();
  const { nome, marca } = useMarca();
  /** Quem pôs a própria marca vê o próprio nome na aba. */
  const dentro = !!profile && !!(marca.logo || marca.cor);
  const titulo = comMarca(nomeDaPagina(pathname, search, isAdmin), (dentro && nome) || undefined);
  useEffect(() => { document.title = titulo; }, [titulo]);
  return null;
}
