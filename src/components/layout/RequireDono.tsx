import { Navigate, Outlet } from "react-router-dom";
import { useAcesso } from "@/hooks/queries/useAcesso";

/** Só a conta que opera a plataforma passa. O banco confere de novo em cada consulta. */
export function RequireDono() {
  return useAcesso().plataforma ? <Outlet /> : <Navigate to="/dashboard" replace />;
}
