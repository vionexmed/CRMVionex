import * as React from "react";
import { LayoutList } from "@/components/icones";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BotaoTracejado } from "./Controles";

export interface MenuExibirProps<V extends string, K extends string> {
  /** Tabela, cartões, quadro… */
  visualizacao?: { valor: V; opcoes: { valor: V; rotulo: string; icone?: React.ReactNode }[]; onChange: (v: V) => void };
  ordenacao?: {
    valor: K; opcoes: [K, string][]; onChange: (k: K) => void;
    /** Sem isto o menu não oferece "Crescente / Decrescente" (a ordem já diz: "Maior valor"). */
    direcao?: { valor: "asc" | "desc"; onChange: (d: "asc" | "desc") => void };
  };
  colunas?: { opcoes: readonly { id: string; rotulo: string }[]; visivel: (id: string) => boolean; onAlternar: (id: string) => void };
}

/**
 * "Exibir": como a lista aparece. Formato, ordem e colunas num menu só, como no
 * Explorador de Arquivos. O que MUDA os dados (importar, exportar) fica no "…".
 */
export function MenuExibir<V extends string, K extends string>({ visualizacao, ordenacao, colunas }: MenuExibirProps<V, K>) {
  const grupos: React.ReactNode[] = [];
  if (visualizacao) grupos.push(
    <React.Fragment key="formato">
      <DropdownMenuLabel>Formato</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={visualizacao.valor} onValueChange={(v) => visualizacao.onChange(v as V)}>
        {visualizacao.opcoes.map((o) => (
          <DropdownMenuRadioItem key={o.valor} value={o.valor}>{o.icone}{o.rotulo}</DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </React.Fragment>,
  );
  if (ordenacao) grupos.push(
    <React.Fragment key="ordem">
      <DropdownMenuLabel>Ordenar por</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={ordenacao.valor} onValueChange={(v) => ordenacao.onChange(v as K)}>
        {ordenacao.opcoes.map(([k, rotulo]) => <DropdownMenuRadioItem key={k} value={k}>{rotulo}</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
      {ordenacao.direcao && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={ordenacao.direcao.valor} onValueChange={(v) => ordenacao.direcao!.onChange(v as "asc" | "desc")}>
            <DropdownMenuRadioItem value="asc">Crescente</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="desc">Decrescente</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </>
      )}
    </React.Fragment>,
  );
  if (colunas) grupos.push(
    <React.Fragment key="colunas">
      <DropdownMenuLabel>Colunas</DropdownMenuLabel>
      {colunas.opcoes.map((c) => (
        <DropdownMenuCheckboxItem
          key={c.id}
          checked={colunas.visivel(c.id)}
          // Mantém o menu aberto: ligar três colunas não deve pedir três aberturas.
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={() => colunas.onAlternar(c.id)}
        >
          {c.rotulo}
        </DropdownMenuCheckboxItem>
      ))}
    </React.Fragment>,
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <BotaoTracejado icone={<LayoutList aria-hidden="true" />}>Exibir</BotaoTracejado>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-56 overflow-y-auto">
        {grupos.map((g, i) => <React.Fragment key={i}>{i > 0 && <DropdownMenuSeparator />}{g}</React.Fragment>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
