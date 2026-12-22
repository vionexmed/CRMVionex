import { atrasadoOuAtrasada } from "@/components/atividades/prazo";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, Clock } from "@/components/icones";
import type { TipoIcone } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { BarraDeMensagem } from "@/components/padrao/BarraDeMensagem";
import { cn } from "@/lib/utils";
import type { Database } from "@/integrations/supabase/types";
import { pluralizar } from "@/lib/formato";
import { abreviarEtapa, nomeDaAtividade, quandoCompleto, type ProximaAtividade } from "@/components/negocios/sinais";

/**
 * As peças do resumo de um negócio.
 *
 * O painel do quadro e a página do negócio mostram o MESMO resumo -- trilha de
 * etapas, fatos, alerta de atraso, ações rápidas. Escritos duas vezes, os dois
 * divergiriam no primeiro ajuste, como os quatro selos de situação divergiram
 * antes de `SeloDeNegocio`.
 */

type Stage = Database["public"]["Tables"]["pipeline_stages"]["Row"];

/* ── Trilha de etapas ──────────────────────────────────────────────────────── */

/**
 * A ponta de seta é `clip-path`, e não `transform`/`rotate` num pseudo-elemento:
 * transform cria bloco de contenção para `position: fixed`, e é exatamente a
 * armadilha que fazia o DragOverlay fugir do cursor (CLAUDE.md). Recorte não
 * tem esse efeito. As pontas da trilha são retas: quem as arredonda é a lista.
 */
const RECORTE = {
  primeira: "polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%)",
  meio: "polygon(0 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 0 100%, 8px 50%)",
  ultima: "polygon(0 0, 100% 0, 100% 100%, 0 100%, 8px 50%)",
  unica: "none",
};

/** A etapa atual é a única cheia; as feitas ficam no tom claro da mesma cor. */
const CORES = {
  open: { atual: "bg-primary-fill text-primary-foreground", feita: "bg-accent text-accent-foreground" },
  won: { atual: "bg-success-fill text-success-foreground", feita: "bg-success-soft text-success" },
  lost: { atual: "bg-destructive-fill text-destructive-foreground", feita: "bg-muted text-muted-foreground" },
};

export function TrilhaDeEtapas({
  etapas, atualId, status, onEscolher, ampla = false,
}: {
  /** Já em ordem e só do funil deste negócio. */
  etapas: Stage[];
  atualId: string | null;
  status: string | null;
  /** Ausente, ou negócio encerrado: a trilha só informa. */
  onEscolher?: (stageId: string) => void;
  /** Há largura para o nome de todas (a página do negócio, fora do celular). */
  ampla?: boolean;
}) {
  const atual = etapas.findIndex((e) => e.id === atualId);
  const clicavel = (status ?? "open") === "open" && !!onEscolher;
  const cores = CORES[(status ?? "open") as keyof typeof CORES] ?? CORES.open;

  return (
    <ol aria-label="Etapas do funil" className="flex w-full gap-0.5 overflow-hidden rounded-md">
      {etapas.map((e, i) => {
        const feita = i < atual;
        const corrente = i === atual;
        const conteudo = (
          <>
            {feita && <Check aria-hidden="true" className="h-4 w-4 shrink-0" />}
            {corrente
              ? <span className="truncate">{e.name}</span>
              : (
                <>
                  {ampla && <span className="truncate max-md:hidden">{e.name}</span>}
                  {/* Sem largura: a feita é só o ✓ e a seguinte, abreviada. O nome inteiro vai no `title`. */}
                  {!feita && <span className={cn("truncate", ampla && "md:hidden")}>{abreviarEtapa(e.name)}</span>}
                </>
              )}
          </>
        );
        const classe = cn(
          "flex h-9 w-full min-w-0 items-center justify-center gap-1.5 pl-3.5 pr-2.5 transition-colors",
          ampla ? "text-xs md:text-sm" : "text-xs",
          corrente ? cn(cores.atual, "font-semibold") : feita ? cores.feita : "bg-muted text-muted-foreground",
          clicavel && !corrente && "hover:bg-pressionado hover:text-foreground focus-visible:outline-none focus-visible:underline",
        );
        const estilo = {
          clipPath: etapas.length === 1 ? RECORTE.unica : i === 0 ? RECORTE.primeira : i === etapas.length - 1 ? RECORTE.ultima : RECORTE.meio,
        };
        return (
          // Sem largura, a corrente ganha mais espaço: é a única cujo nome importa ler inteiro.
          <li key={e.id} className={cn("min-w-0", corrente ? (ampla ? "flex-[1.8] md:flex-[1.2]" : "flex-[1.8]") : "flex-1")} title={e.name}>
            {clicavel && !corrente ? (
              <button type="button" onClick={() => onEscolher!(e.id)} className={classe} style={estilo}
                aria-label={`Mover para ${e.name}`}>
                {conteudo}
              </button>
            ) : (
              <span className={classe} style={estilo} aria-current={corrente ? "step" : undefined}>
                {conteudo}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** "Na etapa há 16 dias · média do funil: 8 dias", embaixo da trilha. */
export function TempoNaEtapa({ naEtapa, parado, media = null }: { naEtapa: number | null; parado: number; media?: number | null }) {
  return (
    <p className="text-xs text-muted-foreground">
      {naEtapa !== null ? (
        <>
          {naEtapa === 0 ? "Entrou na etapa hoje" : <>Na etapa há <span className="font-semibold text-foreground">{naEtapa} {pluralizar(naEtapa, "dia")}</span></>}
          {media !== null && <> · média do funil: {media} {pluralizar(media, "dia")}</>}
        </>
      ) : (
        parado === 0 ? "Movimentado hoje" : <>Último movimento há <span className="font-semibold text-foreground">{parado} {pluralizar(parado, "dia")}</span></>
      )}
    </p>
  );
}

/* ── Fatos ─────────────────────────────────────────────────────────────────── */

export function FatosDoNegocio({ fatos, className }: { fatos: { rotulo: string; valor: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-4 gap-y-3", className)}>
      {fatos.map((f) => (
        <div key={f.rotulo} className="min-w-0">
          <dt className="truncate text-xs text-muted-foreground">{f.rotulo}</dt>
          <dd className="mt-0.5 truncate text-sm font-semibold text-foreground">{f.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/* ── Alerta de atraso ──────────────────────────────────────────────────────── */

export function AlertaDeAtraso({ proxima, onReagendar }: {
  proxima: ProximaAtividade;
  onReagendar?: () => void;
}) {
  const { atividade, diasDeAtraso } = proxima;
  const nome = nomeDaAtividade(atividade);
  const quanto = diasDeAtraso === 0 ? "desde hoje" : `${diasDeAtraso} ${pluralizar(diasDeAtraso, "dia")}`;
  return (
    <BarraDeMensagem
      tom="perigo"
      Icone={Clock}
      title={atividade.title ?? undefined}
      acao={onReagendar && <Button size="sm" variant="outline" onClick={onReagendar} className="shrink-0">Reagendar</Button>}
    >
      <span className="font-semibold">{nome} {atrasadoOuAtrasada(nome)} {quanto}.</span>{" "}
      <span className="text-muted-foreground">Era {quandoCompleto(atividade.due_date!)}.</span>
    </BarraDeMensagem>
  );
}

/* ── Ações rápidas ─────────────────────────────────────────────────────────── */

export type AcaoRapida = {
  chave: string;
  rotulo: string;
  Icone: TipoIcone;
  /** Explica o que acontece, ou por que está apagada. */
  titulo: string;
  onClick?: () => void;
  /** Rota interna: vira <Link>, e o botão do meio do mouse abre outra aba. */
  para?: string;
  desabilitado?: boolean;
};

/**
 * A fileira de atalhos do rodapé do painel.
 *
 * Só entra aqui ação que JÁ EXISTE no CRM: cada tela monta a lista ligando o
 * que tem. Ação sem destino aparece apagada com o motivo no `title` -- "Sem
 * e-mail no contato" ensina mais que um botão sumido.
 */
export function AcoesRapidas({ acoes }: { acoes: AcaoRapida[] }) {
  const base = "flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-md text-xs text-foreground transition-colors hover:bg-secondary active:bg-pressionado focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="grid grid-cols-5 gap-1">
      {acoes.map(({ chave, rotulo, Icone, titulo, onClick, para, desabilitado }) => {
        const miolo = (<><Icone aria-hidden="true" className="h-5 w-5 text-primary" /><span className="truncate">{rotulo}</span></>);
        if (para && !desabilitado) {
          return <Link key={chave} to={para} title={titulo} className={base}>{miolo}</Link>;
        }
        return (
          <button key={chave} type="button" title={titulo} aria-label={titulo} disabled={desabilitado} onClick={onClick}
            className={cn(base, "disabled:pointer-events-none disabled:text-desabilitado [&:disabled>svg]:text-desabilitado")}>
            {miolo}
          </button>
        );
      })}
    </div>
  );
}
