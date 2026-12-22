import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { estaAtrasada, momentoNoCalendario } from "@/components/atividades/filtros";
import type { Activity } from "@/lib/api/activities";
import { ATIVIDADE_ICONE } from "@/lib/atividade-tipos";
import { chaveDoDia, formatarHora, formatarMesAno, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const POR_DIA = 3;
const diaPorExtenso = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });

/** As semanas inteiras que cobrem o mês, de domingo a sábado. */
export function diasDoMes(ano: number, mes: number): Date[] {
  const inicio = 1 - new Date(ano, mes, 1).getDay();
  const semanas = Math.ceil((new Date(ano, mes + 1, 0).getDate() - inicio + 1) / 7);
  return Array.from({ length: semanas * 7 }, (_, i) => new Date(ano, mes, inicio + i));
}

/**
 * O mês. No computador, os compromissos dentro de cada dia; no celular a casa tem 50px, então
 * o dia mostra só os pontos e a lista do dia escolhido fica embaixo, como no Calendário do iPhone.
 */
export function CalendarioDeAtividades({ atividades, onAbrir, onCriar }: {
  atividades: Activity[];
  onAbrir: (a: Activity) => void;
  /** O dia tocado, às 9h. */
  onCriar: (dia: Date) => void;
}) {
  const hoje = chaveDoDia(new Date());
  const [mes, setMes] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [escolhido, setEscolhido] = useState(() => new Date());
  const dias = useMemo(() => diasDoMes(mes.getFullYear(), mes.getMonth()), [mes]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Activity[]>();
    for (const a of atividades) {
      const quando = momentoNoCalendario(a);
      if (!quando) continue;
      const chave = chaveDoDia(quando);
      const lista = mapa.get(chave);
      if (lista) lista.push(a); else mapa.set(chave, [a]);
    }
    for (const lista of mapa.values()) {
      lista.sort((x, y) => Date.parse(momentoNoCalendario(x)!) - Date.parse(momentoNoCalendario(y)!));
    }
    return mapa;
  }, [atividades]);

  const andar = (n: number) => setMes((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const criarEm = (d: Date) => onCriar(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9));
  const doEscolhido = porDia.get(chaveDoDia(escolhido)) ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-1">
        <Button variant="outline" onClick={() => { const d = new Date(); setMes(new Date(d.getFullYear(), d.getMonth(), 1)); setEscolhido(d); }}>Hoje</Button>
        <BotaoDeIcone aria-label="Mês anterior" icone={<ChevronLeft aria-hidden="true" />} className="ml-1" onClick={() => andar(-1)} />
        <BotaoDeIcone aria-label="Próximo mês" icone={<ChevronRight aria-hidden="true" />} onClick={() => andar(1)} />
        <h2 aria-live="polite" className="ml-1 text-base font-semibold first-letter:uppercase">{formatarMesAno(mes)}</h2>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="overflow-hidden rounded-lg bg-card shadow-card">
          <div aria-hidden="true" className="grid grid-cols-7 border-b border-border">
            {DIAS_DA_SEMANA.map((d) => <div key={d} className="px-2 py-2 text-xs text-muted-foreground max-md:text-center">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-px bg-border">
            {dias.map((d) => {
              const chave = chaveDoDia(d);
              const lista = porDia.get(chave) ?? [];
              const foraDoMes = d.getMonth() !== mes.getMonth();
              const nome = diaPorExtenso.format(d);
              const numero = (
                <span className={cn(
                  "flex h-6 min-w-6 items-center justify-center rounded-full text-xs tabular-nums",
                  chave === hoje ? "bg-primary-fill font-semibold text-primary-foreground" : foraDoMes ? "text-desabilitado" : "text-foreground",
                )}>
                  {d.getDate()}
                </span>
              );
              return (
                <div key={chave} className={cn("min-w-0", foraDoMes ? "bg-surface-2" : "bg-card")}>
                  {/* Celular */}
                  <button
                    type="button"
                    aria-label={`${nome}, ${lista.length} ${pluralizar(lista.length, "atividade")}`}
                    aria-pressed={chave === chaveDoDia(escolhido)}
                    onClick={() => setEscolhido(d)}
                    className="flex h-14 w-full flex-col items-center gap-1 pt-1.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-accent md:hidden"
                  >
                    {numero}
                    <span aria-hidden="true" className="flex gap-0.5">
                      {lista.slice(0, 3).map((a) => (
                        <span key={a.id} className={cn("h-1.5 w-1.5 rounded-full", estaAtrasada(a) ? "bg-destructive-fill" : a.completed_at ? "bg-input" : "bg-primary")} />
                      ))}
                    </span>
                  </button>
                  {/* Computador */}
                  <div className="group/dia hidden min-h-28 flex-col gap-0.5 p-1.5 md:flex">
                    <div className="flex items-center justify-between">
                      {numero}
                      <button
                        type="button"
                        aria-label={`Nova atividade em ${nome}`}
                        onClick={() => criarEm(d)}
                        className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground opacity-0 outline-none hover:bg-secondary hover:text-primary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/dia:opacity-100"
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>
                    {lista.slice(0, POR_DIA).map((a) => <Compromisso key={a.id} atividade={a} onAbrir={onAbrir} />)}
                    {lista.length > POR_DIA && (
                      <Popover>
                        <PopoverTrigger className="rounded px-1.5 py-0.5 text-left text-xs text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                          Mais {lista.length - POR_DIA}
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-72 p-2">
                          <p className="px-1.5 pb-1.5 text-sm font-semibold first-letter:uppercase">{nome}</p>
                          <div className="flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                            {lista.map((a) => <Compromisso key={a.id} atividade={a} onAbrir={onAbrir} />)}
                          </div>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* O dia escolhido, no celular */}
        <section aria-label="Atividades do dia" className="mt-4 md:hidden">
          <div className="flex items-center justify-between gap-2">
            <h3 className="vx-titulo-item first-letter:uppercase">{diaPorExtenso.format(escolhido)}</h3>
            <BotaoDeIcone aria-label="Nova atividade neste dia" icone={<Plus aria-hidden="true" />} onClick={() => criarEm(escolhido)} />
          </div>
          {doEscolhido.length === 0
            ? <p className="py-2 text-sm text-muted-foreground">Nada marcado neste dia.</p>
            : (
              <div className="flex flex-col gap-1">
                {doEscolhido.map((a) => <Compromisso key={a.id} atividade={a} onAbrir={onAbrir} grande />)}
              </div>
            )}
        </section>
      </div>
    </div>
  );
}

function Compromisso({ atividade: a, onAbrir, grande = false }: { atividade: Activity; onAbrir: (a: Activity) => void; grande?: boolean }) {
  const Icone = ATIVIDADE_ICONE[a.type];
  const atrasada = estaAtrasada(a);
  return (
    <button
      type="button"
      onClick={() => onAbrir(a)}
      title={a.title}
      className={cn(
        "flex w-full min-w-0 items-center gap-1.5 rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        grande ? "min-h-11 bg-card px-3 text-sm shadow-card" : "px-1.5 py-0.5 text-xs",
        atrasada ? "bg-destructive-soft text-destructive hover:underline"
          : a.completed_at ? "text-muted-foreground hover:bg-secondary" : !grande && "bg-accent text-accent-foreground hover:bg-secondary",
      )}
    >
      <Icone aria-hidden="true" className={cn("shrink-0", grande ? "h-4 w-4" : "h-3 w-3")} />
      <span className="shrink-0 tabular-nums">{formatarHora(momentoNoCalendario(a))}</span>
      <span className={cn("truncate", a.completed_at && "line-through")}>{a.title}</span>
      {atrasada && <span className="sr-only">, atrasada</span>}
    </button>
  );
}
