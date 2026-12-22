import { useEffect, useRef, useState } from "react";
import { EVENTO_ABRIR_NOVO } from "@/components/atalhos/atalhos";
import { Plus } from "@/components/icones";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { O_QUE_CRIAR, useCriar, type Criar } from "./criar";

/** O "Novo" da barra: criar qualquer registro sem ir até a tela dele. */
export function MenuNovo({ className }: { className?: string }) {
  const criar = useCriar();
  const [aberto, setAberto] = useState(false);
  /** Escolheu um item: o foco é da janela que abriu, e não volta para cá. */
  const escolheu = useRef(false);
  useEffect(() => {
    const abrir = () => setAberto(true);
    window.addEventListener(EVENTO_ABRIR_NOVO, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR_NOVO, abrir);
  }, []);
  return (
    <DropdownMenu open={aberto} onOpenChange={setAberto}>
      <Tooltip>
        {/* Só o Tab abre a dica. O foco devolvido pela janela que fechou vem sem origem, e a
            dica aberta por ele engolia o próximo Esc. */}
        <TooltipTrigger asChild onFocus={(e) => { if (!e.relatedTarget) e.preventDefault(); }}>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label="Novo" aria-keyshortcuts="N" className={className}><Plus aria-hidden="true" className="h-5 w-5" /></button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">Novo (N)</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-44" onCloseAutoFocus={(e) => { if (escolheu.current) e.preventDefault(); escolheu.current = false; }}>
        {O_QUE_CRIAR.map(({ tipo, rotulo, Icone }) => (
          <DropdownMenuItem key={tipo} onSelect={() => { escolheu.current = true; criar({ tipo } as Criar); }}><Icone aria-hidden="true" />{rotulo}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
