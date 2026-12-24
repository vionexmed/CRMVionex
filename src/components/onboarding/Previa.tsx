import { Building2, CheckSquare, Home, Instagram, Mail, MessageCircle, MessageSquare, Phone, Plus, Receipt, Search, SquareKanban, Users, type TipoIcone } from "@/components/icones";
import { saudacao } from "@/components/inicio/saudacao";
import { LogoDaEmpresa } from "@/components/layout/Marca";
import { formatarMoedaInteira } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { funilDe } from "./funis";
import type { Rascunho } from "./rascunho";

const MENU: [string, TipoIcone][] = [["Início", Home], ["Atendimento", MessageSquare], ["Atividades", CheckSquare], ["Pipeline", SquareKanban], ["Orçamentos", Receipt], ["Contatos", Users], ["Empresas", Building2]];
/** A página que cada passo mostra. */
const TELA = ["Início", "Pipeline", "Atendimento", "Pipeline", "Início"];
const PESSOAS = ["Carla Ribeiro", "Marcos Lima", "Renata Alves", "João Prado", "Luiza Costa", "Diego Matos", "Aline Souza"];
const FALAS = ["Oi! Queria um orçamento.", "Pode ser na quinta de manhã?", "Recebi, vou olhar hoje.", "Vocês atendem na minha região?", "Fechado, obrigada!", "Qual a forma de pagamento?", "Vou falar com meu sócio."];
const CANAL: Record<string, TipoIcone> = { WhatsApp: MessageCircle, Instagram, "E-mail": Mail, "Ligação": Phone };
const VALORES = [4800, 12500, 7200, 3100, 9600, 15400, 6700, 2900, 8300, 18200, 5400];
const MESES = [34, 46, 40, 58, 52, 69, 63, 88];

const Rosto = ({ nome, className }: { nome: string; className?: string }) => (
  <span className={cn("flex shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground", className ?? "h-9 w-9")}>{nome.split(" ").map((p) => p[0]).join("")}</span>
);

/**
 * O CRM desta empresa, montando-se com as respostas: nome e logo no menu, moeda nos valores, canais nas
 * conversas, etapas no funil. É só um desenho, e o leitor de tela passa reto.
 */
export function Previa({ rascunho: r, passo, quem }: { rascunho: Rascunho; passo: number; quem?: string }) {
  const nome = r.nome.trim() || "Sua empresa", tela = TELA[passo];
  return (
    <figure aria-hidden="true" className="absolute left-10 top-1/2 w-[max(50rem,calc(100%+2rem))] -translate-y-1/2 select-none xl:left-14">
      <div className="grid h-[min(44rem,calc(100dvh-8rem))] grid-cols-[12rem_minmax(0,1fr)] overflow-hidden rounded-2xl bg-sidebar shadow-janela duration-700 animate-in fade-in-0 slide-in-from-bottom-8 motion-reduce:animate-none">
        <div className="flex flex-col gap-1 p-3">
          <div className="mb-2 flex h-11 items-center gap-2.5 px-1.5">
            <MarcaNaPrevia nome={nome} marca={r.marca} />
          </div>
          <span className="flex h-9 items-center gap-3 px-2.5 text-sm text-muted-foreground"><Search className="h-5 w-5" />Buscar</span>
          <span className="mb-3 flex h-9 items-center gap-3 rounded-md bg-card px-2.5 text-sm font-semibold shadow-card"><Plus className="h-5 w-5 text-primary" />Novo</span>
          {MENU.map(([rotulo, Icone]) => {
            const aberta = rotulo === tela;
            return (
              <span key={rotulo} className={cn("flex h-9 items-center gap-3 rounded-md px-2.5 text-sm transition-colors", aberta ? "bg-card font-semibold shadow-card" : "text-muted-foreground")}>
                <Icone filled={aberta} className={cn("h-5 w-5", aberta && "text-primary")} />{rotulo}
              </span>
            );
          })}
        </div>
        <div key={tela} className="m-2 ml-0 overflow-hidden rounded-xl border border-border bg-background p-6 duration-500 animate-in fade-in-0 slide-in-from-bottom-3 motion-reduce:animate-none">
          {tela === "Início" && <Inicio r={r} quem={quem} />}
          {tela === "Atendimento" && <Atendimento r={r} />}
          {tela === "Pipeline" && <Funil r={r} />}
        </div>
      </div>
      <figcaption className="absolute -bottom-8 left-1 text-xs text-foreground/70">Dados de exemplo</figcaption>
    </figure>
  );
}

/** No celular não cabe a prévia: a etiqueta da empresa, sobre a cor dela, faz esse papel. */
export function EtiquetaDaEmpresa({ rascunho: { nome, marca } }: { rascunho: Rascunho }) {
  return (
    <div aria-hidden="true" className="vx-vitrine mt-5 flex h-28 items-center justify-center overflow-hidden rounded-xl px-6 lg:hidden">
      <span className="flex h-14 max-w-full items-center gap-3 rounded-lg bg-card px-3.5 shadow-janela">
        <MarcaNaPrevia nome={nome.trim() || "Sua empresa"} marca={marca} />
      </span>
    </div>
  );
}

function MarcaNaPrevia({ nome, marca }: { nome: string; marca: Rascunho["marca"] }) {
  return (
    <>
      {marca.logo
        ? <LogoDaEmpresa marca={marca} nome="" className={marca.larga ? "h-9 w-36 px-2 py-1" : "h-9 w-9 p-1"} />
        : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-fill text-base font-semibold text-primary-foreground">{(Array.from(nome)[0] ?? "").toUpperCase()}</span>}
      {!(marca.logo && marca.larga) && <span className="truncate text-base font-semibold">{nome}</span>}
    </>
  );
}

function Inicio({ r, quem }: { r: Rascunho; quem?: string }) {
  const moeda = (v: number) => formatarMoedaInteira(v, r.moeda);
  return (
    <>
      <p className="text-2xl font-semibold">{saudacao(new Date().getHours())}{quem && `, ${quem}`}</p>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {([["Vendido neste mês", 48200, "8 vendas"], ["Em aberto", 126900, "21 negócios no funil"], ["Ticket médio", 6025, "12% a mais que no mês passado"]] as const).map(([rotulo, v, apoio]) => (
          <div key={rotulo} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <p className="truncate text-sm text-muted-foreground">{rotulo}</p>
            <p className="mt-1.5 truncate text-xl font-semibold tabular-nums">{moeda(v)}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{apoio}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-border bg-card p-5 shadow-card">
        <p className="text-base font-semibold">Receita por mês</p>
        <div className="mt-6 flex h-56 items-end gap-4">
          {MESES.map((h, i) => <span key={i} className={cn("flex-1 origin-bottom rounded-t-md duration-700 animate-in slide-in-from-bottom-6 motion-reduce:animate-none", i === MESES.length - 1 ? "bg-primary-fill" : "bg-primary/25")} style={{ height: `${h}%` }} />)}
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-border bg-card p-5 shadow-card">
        <p className="text-base font-semibold">Hoje</p>
        {["Retornar o orçamento da Carla", "Ligar para o Marcos"].map((t) => <p key={t} className="mt-3 flex items-center gap-3 text-sm"><span className="h-5 w-5 rounded-full border border-input" />{t}</p>)}
      </div>
    </>
  );
}

function Atendimento({ r }: { r: Rascunho }) {
  const canais = r.canais.filter((c) => CANAL[c]);
  return (
    <>
      <p className="text-2xl font-semibold">Atendimento</p>
      <div className="mt-5 grid grid-cols-[15rem_minmax(0,1fr)] gap-3">
        <ul>
          {PESSOAS.map((pessoa, i) => {
            const Icone = CANAL[canais[i % canais.length]] ?? MessageCircle;
            return (
              <li key={pessoa} className={cn("flex items-center gap-3 rounded-lg p-3", i === 0 && "bg-card shadow-card")}>
                <Rosto nome={pessoa} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{pessoa}</span><span className="block truncate text-xs text-muted-foreground">{FALAS[i]}</span></span>
                <Icone className={cn("h-4 w-4 shrink-0", i < 3 ? "text-primary" : "text-muted-foreground")} />
              </li>
            );
          })}
        </ul>
        <div className="space-y-3 rounded-xl border border-border bg-card p-5 text-sm shadow-card">
          <p className="border-b border-border pb-3 text-base font-semibold">{PESSOAS[0]}</p>
          <p className="w-fit max-w-[80%] rounded-lg bg-secondary px-3.5 py-2.5">{FALAS[0]}</p>
          <p className="ml-auto w-fit max-w-[80%] rounded-lg bg-primary-fill px-3.5 py-2.5 text-primary-foreground">Oi, Carla! Claro, já preparo para você.</p>
          <p className="ml-auto w-fit max-w-[80%] rounded-lg bg-primary-fill px-3.5 py-2.5 text-primary-foreground">Posso enviar por aqui mesmo?</p>
          <p className="w-fit max-w-[80%] rounded-lg bg-secondary px-3.5 py-2.5">Pode sim!</p>
        </div>
      </div>
    </>
  );
}

function Funil({ r }: { r: Rascunho }) {
  const { etapas } = funilDe(r.funil);
  return (
    <>
      <p className="text-2xl font-semibold">Pipeline</p>
      <div key={r.funil} className="mt-5 flex gap-2.5">
        {etapas.map(([etapa], c) => (
          <div key={etapa} className="w-[9.25rem] shrink-0 rounded-xl bg-surface-2 p-2.5 duration-500 animate-in fade-in-0 slide-in-from-right-6 [animation-fill-mode:backwards] motion-reduce:animate-none" style={{ animationDelay: `${c * 60}ms` }}>
            <p className="truncate px-1 text-sm font-semibold">{etapa}</p>
            {Array.from({ length: Math.min(5, etapas.length - c + 1) }, (_, i) => {
              const k = c * 3 + i, pessoa = PESSOAS[k % PESSOAS.length];
              return (
                <div key={i} className="mt-2.5 rounded-lg bg-card p-3 shadow-card">
                  <p className="truncate text-sm">{pessoa}</p>
                  <p className="mt-2 flex items-center justify-between text-sm font-semibold tabular-nums">{formatarMoedaInteira(VALORES[k % VALORES.length], r.moeda)}<Rosto nome={PESSOAS[(k + 2) % PESSOAS.length]} className="h-6 w-6 !text-[0.625rem]" /></p>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
