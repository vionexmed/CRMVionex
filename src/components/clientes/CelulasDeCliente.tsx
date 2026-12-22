import { atrasadoOuAtrasada } from "@/components/atividades/prazo";
import type { ReactNode } from "react";
import { Plus } from "@/components/icones";
import { cn } from "@/lib/utils";
import { AvatarDaPessoa } from "@/components/negocios/AvatarDaPessoa";
import { tonsDaEquipe } from "@/components/negocios/sinais";
import { getContactOrigin, nomeDaCampanha, LIFECYCLE_LABELS, type LifecycleStage } from "@/lib/contact-options";
import { diasDeAtraso, diaEHoraCurtos, diasSemContato, ultimoContatoTexto } from "@/components/clientes/tempoDeLista";
import type { ProximaDoContato } from "@/components/clientes/useProximasAtividades";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * Peças de célula compartilhadas por Contatos, Empresas e o kanban.
 *
 * Uma só tradução de estágio para tom: antes cada tela pintava o mesmo estágio
 * com a sua cor, e a mesma pessoa mudava de cor conforme a tela em que se
 * olhava. Tom é token: muda com o tema escuro e com a cor de destaque.
 */
export const rotuloDoEstagio = (e: LifecycleStage | string): string => LIFECYCLE_LABELS[e as LifecycleStage] ?? e;

/**
 * A jornada é uma ORDEM, então é uma cor só que escurece a cada passo; cliente é o
 * verde de ganho e desqualificado, o cinza. A cor fica no ponto: o nome do estágio é
 * texto, e cinco cores de letra na mesma coluna competiam com o nome da pessoa.
 */
const COR_DO_ESTAGIO: Record<LifecycleStage, string> = {
  lead: "bg-stage-1",
  contacted: "bg-stage-2",
  qualified: "bg-stage-4",
  opportunity: "bg-stage-6",
  customer: "bg-success-fill",
  disqualified: "bg-muted-foreground",
};

export function EstagioSelo({ stage, compacto = false }: { stage: LifecycleStage | null; compacto?: boolean }) {
  const e = stage ?? "lead";
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap", compacto ? "gap-1.5 text-xs" : "gap-2 text-sm")}>
      <span aria-hidden="true" className={cn("shrink-0 rounded-full", compacto ? "h-1.5 w-1.5" : "h-2 w-2", COR_DO_ESTAGIO[e])} />
      {rotuloDoEstagio(e)}
    </span>
  );
}

/** Origens que a pessoa digita com nome conhecido; as demais usam a cor de `getContactOrigin`. */
const COR_DA_ORIGEM: Record<string, string> = {
  whatsapp: "hsl(var(--chart-7))", instagram: "hsl(var(--chart-6))", "e-mail": "hsl(var(--chart-1))",
  indicação: "hsl(var(--chart-2))", site: "hsl(var(--chart-1))", evento: "hsl(var(--chart-8))",
};

/**
 * Origem é categoria, não estado: pílula neutra. A bolinha mantém a cor que
 * `getContactOrigin` já devolve, para a origem continuar reconhecível.
 */
export function OrigemSelo({ metadata }: { metadata: unknown }) {
  const o = getContactOrigin(metadata as Record<string, unknown> | null);
  const campanha = nomeDaCampanha(metadata as Record<string, unknown> | null);
  return (
    /*
     * A ORIGEM TRUNCA, não vaza. O nome vem do que a pessoa digitou ao importar
     * ("APROXIMA MED 2026", "Congresso Brasileiro de Ortopedia 2026") e não tem
     * limite; sem `max-w-full` + `truncate` a pílula passava por cima da coluna
     * ao lado e escondia a pontuação. O nome inteiro continua no `title`.
     */
    <span title={campanha} className="inline-flex h-6 min-w-0 max-w-full items-center gap-1.5 rounded border border-border bg-card px-2 text-xs text-foreground">
      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: COR_DA_ORIGEM[o.label.toLowerCase()] ?? o.color }} />
      <span className="truncate">{campanha}</span>
    </span>
  );
}

/** Dias sem contato a partir dos quais o texto fica vermelho. */
const DIAS_PARA_ATRASO = 7;

/**
 * "há 2 h", "ontem", "há 8 dias" -- vermelho depois de uma semana.
 *
 * Sem data de interação o texto diz isso, em vez de inventar uma: contato que
 * nunca foi tocado não é "há 0 dias".
 */
export function UltimoContato({ data }: { data: Date | null | undefined }) {
  if (!data) return <span className="text-muted-foreground">Sem contato</span>;
  const atrasado = diasSemContato(data) > DIAS_PARA_ATRASO;
  return (
    <span className={cn("whitespace-nowrap", atrasado ? "font-semibold text-destructive" : "text-foreground")}>
      {ultimoContatoTexto(data)}
    </span>
  );
}

/**
 * Próxima atividade: "Ligação · seg 09:00", "Aguardando atendimento" (vermelho,
 * o contato escreveu e ninguém respondeu), "Ligação atrasada 1 d" (vermelho) ou
 * "Sem atividade" (cinza). Quem espera resposta vence a agenda: é o que está
 * queimando agora.
 */
export function ProximaAtividade({ info }: { info: ProximaDoContato | undefined }) {
  if (info?.aguardando) return <span className="whitespace-nowrap font-semibold text-destructive">Aguardando atendimento</span>;
  const a = info?.atividade;
  if (!a) return <span className="whitespace-nowrap text-muted-foreground">Sem atividade</span>;
  if (!a.vence) return <span className="whitespace-nowrap text-foreground">{a.titulo}</span>;
  if (a.vence.getTime() < Date.now()) {
    return <span className="whitespace-nowrap font-semibold text-destructive">{a.titulo} {atrasadoOuAtrasada(a.titulo)} {diasDeAtraso(a.vence)} d</span>;
  }
  return <span className="whitespace-nowrap text-foreground">{a.titulo} · {diaEHoraCurtos(a.vence)}</span>;
}

type Membro = { id: string; name: string | null; email: string | null };

function primeiroNome(nome: string | null | undefined): string {
  return (nome ?? "").trim().split(/\s+/)[0] || "";
}

/**
 * Responsável: iniciais + primeiro nome, ou "+ Atribuir" tracejado. Os dois
 * abrem a troca de responsável que a tela já tinha -- o chip é a porta de
 * entrada, não uma troca nova.
 */
export function ResponsavelCelula({ ownerId, membros, onChange, rotuloDe }: {
  ownerId: string | null;
  membros: Membro[];
  onChange?: (novo: string | null) => void;
  /** Texto para leitor de tela: "Responsável por Paula Ramos". */
  rotuloDe: string;
}) {
  const dono = ownerId ? membros.find((m) => m.id === ownerId) : undefined;
  const nome = dono?.name || dono?.email || "";
  const gatilho: ReactNode = dono ? (
    <span className="inline-flex items-center gap-2">
      <AvatarDaPessoa nome={nome} tom={tonsDaEquipe(membros).get(dono.id)} />
      <span className="truncate">{primeiroNome(nome) || nome}</span>
    </span>
  ) : (
    <span className="inline-flex h-7 items-center gap-1 rounded border border-dashed border-input px-2 text-muted-foreground">
      <Plus aria-hidden="true" className="h-3 w-3" />Atribuir
    </span>
  );
  // Sem troca disponível (Empresas), "+ Atribuir" seria um botão que não faz nada.
  if (!onChange) return dono ? gatilho : <span className="text-xs text-muted-foreground">—</span>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={rotuloDe} className="vx-control rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {gatilho}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {membros.map((m) => (
          <DropdownMenuItem key={m.id} onClick={() => onChange(m.id)}>{m.name || m.email}</DropdownMenuItem>
        ))}
        {ownerId && <DropdownMenuItem onClick={() => onChange(null)}>Remover responsável</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
