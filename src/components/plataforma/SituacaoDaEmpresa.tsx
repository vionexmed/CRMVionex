import { SeloComPonto } from "@/components/layout/ListaV1";
import { situacaoDe, type EmpresaCliente } from "@/lib/api/plataforma";

export function SituacaoDaEmpresa({ empresa }: { empresa: EmpresaCliente }) {
  const s = situacaoDe(empresa);
  return <SeloComPonto tom={s === "bloqueada" ? "perigo" : s === "ativa" ? "sucesso" : "neutro"}>{s === "bloqueada" ? "Bloqueada" : s === "ativa" ? "Ativa" : "Parada"}</SeloComPonto>;
}
