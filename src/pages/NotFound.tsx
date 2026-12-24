import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { TelaDeErro } from "@/components/erro/TelaDeErro";

export default function NotFound() {
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  useEffect(() => { console.error("404 Error:", pathname); }, [pathname]);
  // Quem chegou direto pelo endereço não tem para onde voltar.
  return <main><TelaDeErro motivo="endereco" aoVoltar={key === "default" ? undefined : () => navigate(-1)} /></main>;
}
