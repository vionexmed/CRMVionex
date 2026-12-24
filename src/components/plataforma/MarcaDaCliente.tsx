import type { CSSProperties } from "react";
import { iniciais } from "@/components/layout/ListaV1";
import { LogoDaEmpresa } from "@/components/layout/Marca";
import type { EmpresaCliente } from "@/lib/api/plataforma";
import { SEM_NOME } from "@/lib/perfil-da-empresa";
import { cn } from "@/lib/utils";
import { semCadastro } from "./clientes";

const MEDIDA = {
  sm: { caixa: "h-8 w-8 text-xs", larga: "" },
  md: { caixa: "h-12 w-12 text-base", larga: "h-12 max-w-[9rem] px-2.5 py-1.5" },
  lg: { caixa: "h-16 w-16 text-xl", larga: "h-16 max-w-[13rem] px-3.5 py-2" },
};

/** A logo da empresa cliente. Sem logo, as iniciais no mesmo lugar. Logo com o nome escrito não se lê em 32px: lá também vão as iniciais. */
export function MarcaDaCliente({ empresa: e, tamanho = "md", className }: { empresa: EmpresaCliente; tamanho?: keyof typeof MEDIDA; className?: string }) {
  const marca = e.cadastro?.marca, m = MEDIDA[tamanho];
  if (marca?.logo && !(marca.larga && tamanho === "sm")) return <LogoDaEmpresa marca={marca} nome="" className={cn(marca.larga ? m.larga : cn(m.caixa, "p-1"), tamanho !== "sm" && "rounded-lg", className)} />;
  return (
    <span aria-hidden="true" className={cn("flex shrink-0 select-none items-center justify-center bg-card font-semibold text-neutral shadow-card", tamanho === "sm" ? "rounded-md" : "rounded-lg", m.caixa, className)}>
      {iniciais(e.nome === SEM_NOME ? e.dono_nome : e.nome)}
    </span>
  );
}

/** A faixa nas cores da empresa. Quem ainda não contou nada, ou está sem acesso, fica sem cor. */
export function FaixaDaCliente({ empresa: e, className }: { empresa: EmpresaCliente; className?: string }) {
  const apagada = e.bloqueada || semCadastro(e), cor = e.cadastro?.marca.cor;
  return <span aria-hidden="true" className={cn("block shrink-0", apagada ? "bg-secondary" : "vx-vitrine", className)} style={!apagada && cor ? { "--cor": cor } as CSSProperties : undefined} />;
}
