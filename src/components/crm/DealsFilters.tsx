import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { X } from "@/components/icones";
import type { Database } from "@/integrations/supabase/types";
import { BarraDeFiltros } from "@/components/layout/BarraDeAcoes";
import { OPCOES_DE_INTERVALO, type IntervaloDoFunil } from "@/components/negocios/ordem-e-intervalo";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export interface DealFilters {
  ownerId?: string;
  minValue?: number;
  maxValue?: number;
  closeDateFrom?: string;
  closeDateTo?: string;
}

interface DealsFiltersProps {
  filters: DealFilters;
  onFiltersChange: (f: DealFilters) => void;
  members: Profile[];
  /** "Criados em": mora na URL à parte, porque a lista paginada o aplica no servidor. */
  criadosEm?: { valor: IntervaloDoFunil; onChange: (v: IntervaloDoFunil) => void };
  /** Controles extras do painel (os sinais do quadro), depois dos campos. */
  children?: ReactNode;
}

export function DealsFilters({ filters, onFiltersChange, members, criadosEm, children }: DealsFiltersProps) {
  const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== "");

  return (
    <BarraDeFiltros>
      <div className="space-y-1">
        <Label>Responsável</Label>
        <Select
          value={filters.ownerId || "all"}
          onValueChange={(v) => onFiltersChange({ ...filters, ownerId: v === "all" ? undefined : v })}
        >
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            {members.map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.name || m.email}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {criadosEm && (
        <div className="space-y-1">
          <Label htmlFor="funil-criados">Criados em</Label>
          <Select value={criadosEm.valor} onValueChange={(v) => criadosEm.onChange(v as IntervaloDoFunil)}>
            <SelectTrigger id="funil-criados" className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              {OPCOES_DE_INTERVALO.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.rotulo}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="funil-minimo">Valor mínimo</Label>
        <Input
          id="funil-minimo"
          type="number"
          className="w-28"
          placeholder="0"
          value={filters.minValue ?? ""}
          onChange={(e) => onFiltersChange({ ...filters, minValue: e.target.value ? Number(e.target.value) : undefined })}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="funil-maximo">Valor máximo</Label>
        <Input
          id="funil-maximo"
          type="number"
          className="w-28"
          placeholder="Sem limite"
          value={filters.maxValue ?? ""}
          onChange={(e) => onFiltersChange({ ...filters, maxValue: e.target.value ? Number(e.target.value) : undefined })}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="funil-fecha-de">Fecha de</Label>
        <Input
          id="funil-fecha-de"
          type="date"
          className="w-36"
          value={filters.closeDateFrom ?? ""}
          onChange={(e) => onFiltersChange({ ...filters, closeDateFrom: e.target.value || undefined })}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="funil-fecha-ate">até</Label>
        <Input
          id="funil-fecha-ate"
          type="date"
          className="w-36"
          value={filters.closeDateTo ?? ""}
          onChange={(e) => onFiltersChange({ ...filters, closeDateTo: e.target.value || undefined })}
        />
      </div>

      {children && <div className="flex items-end self-end">{children}</div>}

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="self-end"
          onClick={() => onFiltersChange({})}
        >
          <X />Limpar filtros
        </Button>
      )}
    </BarraDeFiltros>
  );
}
