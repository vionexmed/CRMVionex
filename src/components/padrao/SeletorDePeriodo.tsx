import * as React from "react";
import { CalendarDays, Check, ChevronDown } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface SeletorDePeriodoProps<P extends string> {
  /** Nome do botão para leitor de tela: "Período do painel". */
  rotulo: string;
  valor: P;
  opcoes: readonly { valor: P; rotulo: string }[];
  onChange: (p: P) => void;
  /** Os dias que o período cobre ("1–22 dez"), ao lado do nome dele. */
  intervalo?: string | null;
  /** Duas datas à escolha ("AAAA-MM-DD"). Sem isto, só os períodos da lista. */
  datas?: { ativas: boolean; de: string; ate: string; onAplicar: (de: string, ate: string) => void };
  /** Outro grupo de escolhas abaixo da lista. Recebe como fechar o painel. */
  children?: (fechar: () => void) => React.ReactNode;
  /** Quando há outros filtros ao lado: no celular fica só o nome do período. */
  compactoNoCelular?: boolean;
  className?: string;
}

/** O período de uma tela inteira: o nome e os dias à vista, a lista e as datas livres no painel. */
export function SeletorDePeriodo<P extends string>({
  rotulo, valor, opcoes, onChange, intervalo, datas, children, compactoNoCelular, className,
}: SeletorDePeriodoProps<P>) {
  const [aberto, setAberto] = React.useState(false);
  const fechar = () => setAberto(false);
  const nome = datas?.ativas ? null : opcoes.find((o) => o.valor === valor)?.rotulo;

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label={`${rotulo}: ${[nome, intervalo].filter(Boolean).join(", ")}`} className={cn("font-normal", className)}>
          <CalendarDays aria-hidden="true" className="text-muted-foreground" />
          {nome}
          {intervalo && <span className={cn(nome && "text-muted-foreground", nome && compactoNoCelular && "max-sm:hidden")}>{intervalo}</span>}
          <ChevronDown aria-hidden="true" className="-mr-1 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-1">
        <GrupoDeEscolhas rotulo="Período">
          {opcoes.map((o) => (
            <Escolha key={o.valor} marcada={!datas?.ativas && o.valor === valor} onClick={() => { onChange(o.valor); fechar(); }}>
              {o.rotulo}
            </Escolha>
          ))}
        </GrupoDeEscolhas>
        {children && <div className="-mx-1 mt-1 border-t border-border px-1 pt-1">{children(fechar)}</div>}
        {datas && (
          <DatasLivres de={datas.de} ate={datas.ate} onAplicar={(de, ate) => { datas.onAplicar(de, ate); fechar(); }} />
        )}
      </PopoverContent>
    </Popover>
  );
}

export function GrupoDeEscolhas({ rotulo, titulo, children }: { rotulo: string; titulo?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={rotulo}>
      {titulo && <p aria-hidden="true" className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{titulo}</p>}
      {children}
    </div>
  );
}

/** Um item da lista, com a mesma medida e a mesma marca dos menus. */
export function Escolha({ marcada, onClick, children }: { marcada: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={marcada}
      onClick={onClick}
      className="relative flex min-h-8 w-full items-center rounded py-1.5 pl-8 pr-2 text-left text-sm outline-none transition-colors hover:bg-secondary focus-visible:bg-secondary max-md:min-h-11"
    >
      {marcada && <Check aria-hidden="true" className="absolute left-2 h-4 w-4 text-primary" />}
      {children}
    </button>
  );
}

/** As datas só valem no "Aplicar": digitar o ano dispara uma data inteira a cada dígito. */
function DatasLivres({ de, ate, onAplicar }: { de: string; ate: string; onAplicar: (de: string, ate: string) => void }) {
  const [inicio, setInicio] = React.useState(de);
  const [fim, setFim] = React.useState(ate);
  const id = React.useId();
  const invertidas = !!inicio && !!fim && inicio > fim;
  return (
    <form
      className="-mx-1 mt-1 space-y-2 border-t border-border p-3"
      onSubmit={(e) => { e.preventDefault(); if (inicio && fim && !invertidas) onAplicar(inicio, fim); }}
    >
      <div className="grid grid-cols-1 gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-de`} className="w-8 shrink-0 font-normal text-muted-foreground">De</Label>
          <Input id={`${id}-de`} type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor={`${id}-ate`} className="w-8 shrink-0 font-normal text-muted-foreground">Até</Label>
          <Input id={`${id}-ate`} type="date" value={fim} aria-invalid={invertidas || undefined} onChange={(e) => setFim(e.target.value)} />
        </div>
      </div>
      {invertidas && <p role="alert" className="text-xs text-destructive">A data final vem antes da inicial.</p>}
      <Button type="submit" className="w-full" disabled={!inicio || !fim || invertidas}>Aplicar datas</Button>
    </form>
  );
}
