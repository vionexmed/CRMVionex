import { useEffect, useLayoutEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { DESENHO_DA_LOGO } from "@/components/layout/desenho-da-logo";
import { useMarca } from "@/hooks/useMarca";
import { guardarMarca, type Marca } from "@/lib/marca-da-empresa";
import { PLATAFORMA } from "@/lib/plataforma";
import { cn } from "@/lib/utils";

/** A logo da plataforma, nas telas de quem ainda não entrou. Preta, e branca só no tema escuro. */
export function MarcaDaPlataforma({ className }: { className?: string }) {
  return (
    <svg role="img" aria-label={PLATAFORMA} viewBox={DESENHO_DA_LOGO.viewBox} className={cn("h-10 w-auto shrink-0 self-start fill-black dark:fill-white [.vx-claro_&]:!fill-black", className)}>
      <path fillRule="evenodd" d={DESENHO_DA_LOGO.d} />
    </svg>
  );
}

/** A logo sobre o fundo para o qual foi feita: branco, ou escuro se ela é clara. Igual nos dois temas. */
export function LogoDaEmpresa({ marca, nome, className }: { marca: Marca; nome: string; className?: string }) {
  return (
    <span className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-md shadow-card", marca.clara ? "bg-neutral-900" : "bg-white", className)}>
      <img src={marca.logo} alt={nome} draggable={false} className="h-full w-full object-contain" />
    </span>
  );
}

const Inicial = ({ nome, className }: { nome: string; className?: string }) => (
  <span aria-hidden="true" className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-fill text-sm font-semibold text-primary-foreground", className)}>
    {(Array.from(nome)[0] ?? "").toUpperCase()}
  </span>
);

/**
 * A empresa no topo do menu. Logo com o nome escrito ocupa a linha; símbolo vai ao lado do nome; sem
 * logo, a inicial na cor da empresa. `noMenu`: no menu que recolhe, onde a logo larga cede o lugar à inicial
 * e o nome desvia do botão.
 */
export function EmpresaNoTopo({ noMenu = false }: { noMenu?: boolean }) {
  const { nome, marca } = useMarca();
  if (marca.logo && marca.larga) return (
    <>
      {noMenu && <Inicial nome={nome} className="vx-lateral-recolhida" />}
      <LogoDaEmpresa marca={marca} nome={nome} className={cn("h-8 max-w-[9.5rem] px-2 py-1", noMenu && "vx-lateral-aberta absolute left-1.5")} />
    </>
  );
  return (
    <>
      {marca.logo ? <LogoDaEmpresa marca={marca} nome="" className="h-7 w-7 p-0.5" /> : <Inicial nome={nome} />}
      <span data-fiel="com-numeros" className={cn("vx-lateral-aberta truncate text-sm font-semibold text-sidebar-accent-foreground", noMenu && "pr-9")}>{nome}</span>
    </>
  );
}

/** Veste o CRM com a empresa de quem entrou: a cor do sistema e o ícone da aba. Ao sair, volta tudo. */
export function VestirDaEmpresa(): null {
  const { user } = useAuth();
  const { nome, marca, lida } = useMarca();
  const { setCorDaEmpresa } = useTheme();
  // Antes de pintar, para não passar pelo azul.
  useLayoutEffect(() => { setCorDaEmpresa(marca.cor || null); return () => setCorDaEmpresa(null); }, [marca.cor, setCorDaEmpresa]);
  useEffect(() => { if (lida && user) guardarMarca(user.id, { nome, marca }); }, [lida, user, nome, marca]);
  const icone = marca.larga ? "" : marca.logo;
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link || !icone) return;
    const antes = link.href;
    link.href = icone;
    return () => { link.href = antes; };
  }, [icone]);
  return null;
}
