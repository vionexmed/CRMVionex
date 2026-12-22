/**
 * "Comece por aqui": o que falta para a empresa começar a usar o CRM. Só para quem administra
 * (os outros não têm permissão para conectar canal nem convidar), e some quando tudo está
 * feito ou quando a pessoa dispensa.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight, X } from "@/components/icones";
import { useCriar } from "@/components/criar/criar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useOrg } from "@/hooks/useOrg";
import { cn } from "@/lib/utils";
import { usePreparo, type Preparo } from "./useInicio";

const PASSOS: { id: keyof Preparo; titulo: string; porque: string; para?: string }[] = [
  { id: "contatos", titulo: "Trazer seus contatos", porque: "Importe uma planilha ou cadastre à mão.", para: "/settings/integrations?aba=import-export" },
  { id: "whatsapp", titulo: "Conectar o WhatsApp", porque: "A equipe toda responde pelo mesmo número.", para: "/settings/integrations" },
  { id: "email", titulo: "Conectar o e-mail", porque: "As conversas aparecem na ficha de cada cliente.", para: "/settings/email" },
  { id: "negocios", titulo: "Criar o primeiro negócio", porque: "Acompanhe cada venda até fechar." },
  { id: "equipe", titulo: "Convidar a equipe", porque: "Cada pessoa com o próprio acesso.", para: "/team" },
];

const chave = (orgId: string) => `vionex:primeiros-passos:${orgId}`;
function dispensado(orgId: string | null | undefined): boolean {
  try { return !!orgId && localStorage.getItem(chave(orgId)) === "1"; } catch { return false; }
}

export function PrimeirosPassos() {
  const { isAdmin } = useAuth();
  const { orgId } = useOrg();
  const criar = useCriar();
  const [fechado, setFechado] = useState(false);
  const mostrar = isAdmin && !fechado && !dispensado(orgId);
  const { data } = usePreparo(mostrar);
  const feitos = data ? PASSOS.filter((p) => data[p.id]).length : 0;
  if (!mostrar || !data || feitos === PASSOS.length) return null;

  const dispensar = () => {
    setFechado(true);
    try { localStorage.setItem(chave(orgId!), "1"); } catch { /* some só até recarregar */ }
  };
  return (
    <section aria-label="Comece por aqui" className="rounded-lg border border-border bg-card shadow-card">
      <header className="flex items-center gap-3 px-4 pb-2 pt-3">
        <h2 className="vx-titulo-secao">Comece por aqui</h2>
        <span className="text-xs text-muted-foreground">{feitos} de {PASSOS.length} prontos</span>
        <Button variant="ghost" size="icon" className="ml-auto" aria-label="Dispensar os primeiros passos" onClick={dispensar}><X aria-hidden="true" /></Button>
      </header>
      <ul className="divide-y divide-border/60 border-t border-border">
        {PASSOS.map((p) => {
          const feito = data[p.id];
          const corpo = <>
            <span aria-hidden="true" className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full border", feito ? "border-transparent bg-success-fill text-success-foreground" : "border-input")}>{feito && <Check className="h-3 w-3" />}</span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm", feito ? "text-muted-foreground line-through" : "font-semibold")}>{p.titulo}{feito && <span className="sr-only"> (feito)</span>}</span>
              {!feito && <span className="block text-xs text-muted-foreground">{p.porque}</span>}
            </span>
            {!feito && <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />}
          </>;
          const classe = "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left";
          const clicavel = cn(classe, "transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring");
          return (
            <li key={p.id}>
              {feito ? <div className={classe}>{corpo}</div>
                : p.para ? <Link to={p.para} className={clicavel}>{corpo}</Link>
                : <button type="button" className={clicavel} onClick={() => criar({ tipo: "negocio" })}>{corpo}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
