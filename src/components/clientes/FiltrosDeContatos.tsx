import { useState, type ReactNode } from "react";
import { Check } from "@/components/icones";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ChipDeFiltro } from "@/components/layout/ListaV1";
import { LIFECYCLE_LABELS, type LifecycleStage } from "@/lib/contact-options";
import { rotuloDoEstagio } from "@/components/clientes/CelulasDeCliente";

/** "Estágio: Lead, Qualificado, Em negociação", na ordem do avanço e não na da seleção. */
export function textoDosEstagios(estagios: string[]): string {
  const ordem = Object.keys(LIFECYCLE_LABELS);
  return [...estagios].sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b)).map(rotuloDoEstagio).join(", ");
}

/** Seleção de vários estágios, como botões que ligam e desligam. */
export function SeletorDeEstagios({ valor, onChange }: { valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <div role="group" aria-label="Estágios" className="flex flex-wrap gap-1.5">
      {(Object.keys(LIFECYCLE_LABELS) as LifecycleStage[]).map((e) => {
        const ligado = valor.includes(e);
        return (
          <button
            key={e}
            type="button"
            aria-pressed={ligado}
            onClick={() => onChange(ligado ? valor.filter((x) => x !== e) : [...valor, e])}
            className={cn(
              "vx-control inline-flex h-control items-center gap-1.5 rounded-md border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ligado ? "border-primary/40 bg-accent font-semibold text-accent-foreground" : "border-input bg-card text-foreground hover:bg-surface-2",
            )}
          >
            {ligado && <Check aria-hidden="true" className="h-3.5 w-3.5" />}
            {rotuloDoEstagio(e)}
          </button>
        );
      })}
    </div>
  );
}

type Membro = { id: string; name: string | null; email: string | null };

/** "Responsável: Ana": o nome abre a troca, o × remove o filtro. */
export function ChipDeResponsavel({ membros, valor, onChange }: {
  membros: Membro[];
  valor: string;
  onChange: (id: string | undefined) => void;
}) {
  const escolhido = membros.find((m) => m.id === valor);
  const nome = escolhido?.name || escolhido?.email || "Sem nome";
  const corpo = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Responsável: {nome}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={() => onChange(undefined)}>Todos</DropdownMenuItem>
        {membros.map((m) => <DropdownMenuItem key={m.id} onClick={() => onChange(m.id)}>{m.name || m.email}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  return (
    <ChipDeFiltro ativo onRemover={() => onChange(undefined)} rotuloRemover="Remover filtro de responsável">
      {corpo}
    </ChipDeFiltro>
  );
}

/** "+ Nova visão": guarda o filtro atual com um nome. */
export function NovaVisaoDialog({ aberto, onFechar, onSalvar, resumo }: {
  aberto: boolean;
  onFechar: () => void;
  onSalvar: (nome: string) => void;
  /** O que será guardado, em palavras: "Estágio: Lead · Responsável: Ana". */
  resumo: ReactNode;
}) {
  const [nome, setNome] = useState("");
  const salvar = () => { if (nome.trim()) { onSalvar(nome); setNome(""); } };
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) { setNome(""); onFechar(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova visão</DialogTitle>
          <DialogDescription>Guarda os filtros de agora como uma aba de Contatos, neste navegador.</DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); salvar(); }} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="nome-da-visao">Nome da visão</Label>
            <Input id="nome-da-visao" autoFocus value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Oportunidades da Ana" />
          </div>
          <p className="text-xs text-muted-foreground">{resumo}</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" disabled={!nome.trim()}>Salvar visão</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
