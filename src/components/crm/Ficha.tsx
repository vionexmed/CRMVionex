import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { teclaSolta } from "@/components/atalhos/atalhos";
import { SeloDeNegocio } from "@/components/crm/SeloDeNegocio";
import { ChevronDown, ChevronUp } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao/Controles";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Fechamento } from "@/hooks/useRascunho";
import type { Database } from "@/integrations/supabase/types";
import { formatarMoedaInteira } from "@/lib/formato";

/** O que as fichas de contato e de empresa têm em comum. */

const NENHUM = "__none__";

/** Lista em que "nada escolhido" é uma resposta: o Radix não aceita item com valor vazio. */
export function Escolher({ valor, aoMudar, opcoes, vazio = "Não informado", ...props }: {
  valor: string | null | undefined;
  aoMudar: (valor: string) => void;
  opcoes: readonly (readonly [valor: string, rotulo: string])[];
  /** `null` quando sempre há uma escolha. */
  vazio?: string | null;
  id?: string;
}) {
  return (
    <Select value={valor || (vazio === null ? "" : NENHUM)} onValueChange={(v) => aoMudar(v === NENHUM ? "" : v)}>
      <SelectTrigger {...props}><SelectValue /></SelectTrigger>
      <SelectContent>
        {vazio !== null && <SelectItem value={NENHUM}>{vazio}</SelectItem>}
        {opcoes.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/**
 * A janela que se abre para LER começa com o foco nela, e não no primeiro botão: ele nascia
 * com o anel de foco aceso, como se já estivesse escolhido.
 */
export const focarAJanela = (e: Event) => {
  const janela = e.currentTarget as HTMLElement;
  // Um campo com `autoFocus` já pegou o foco: a ficha abriu em edição.
  e.preventDefault();
  if (!janela.contains(document.activeElement)) janela.focus();
};

/** As vizinhas da ficha na lista. Sem `anterior`, é a primeira da página; sem `proxima`, a última. */
export type Vizinhas = { anterior?: () => void; proxima?: () => void };

/** As vizinhas de `id` em `ids`, na ordem em que a lista está na tela. */
export function vizinhasDe(ids: string[], id: string | null | undefined, abrir: (id: string) => void): Vizinhas | undefined {
  const i = id ? ids.indexOf(id) : -1;
  if (i < 0 || ids.length < 2) return undefined;
  return {
    anterior: i > 0 ? () => abrir(ids[i - 1]) : undefined,
    proxima: i < ids.length - 1 ? () => abrir(ids[i + 1]) : undefined,
  };
}

/**
 * Ir para a ficha de cima ou de baixo sem voltar à lista, ao lado do X. Também com J e K,
 * como no Gmail. Passa pelo `fechamento`: o que está em edição não se perde na troca.
 */
export function NavegarNasFichas({ vizinhas, fechamento }: { vizinhas: Vizinhas; fechamento: Fechamento }) {
  const { fechar } = fechamento;
  const atuais = useRef(vizinhas);
  atuais.current = vizinhas;
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const ir = e.key === "j" ? atuais.current.proxima : e.key === "k" ? atuais.current.anterior : undefined;
      // Com outra janela por cima da ficha, a tecla não é daqui.
      if (!ir || !teclaSolta(e) || document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"]').length > 1) return;
      e.preventDefault();
      fechar(ir);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [fechar]);
  return (
    <div className="absolute right-14 top-2.5 z-20 flex">
      <BotaoDeIcone aria-label="Ficha anterior" aria-keyshortcuts="K" disabled={!vizinhas.anterior} onClick={() => vizinhas.anterior && fechar(vizinhas.anterior)} icone={<ChevronUp aria-hidden="true" />} />
      <BotaoDeIcone aria-label="Próxima ficha" aria-keyshortcuts="J" disabled={!vizinhas.proxima} onClick={() => vizinhas.proxima && fechar(vizinhas.proxima)} icone={<ChevronDown aria-hidden="true" />} />
    </div>
  );
}

/** Um bloco da ficha. Os itens sem valor não aparecem; sem nenhum, o bloco some. */
export function BlocoDeDados({ titulo, itens }: { titulo: string; itens: [rotulo: string, valor: ReactNode][] }) {
  const preenchidos = itens.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  if (preenchidos.length === 0) return null;
  return (
    <section>
      <h3 className="vx-titulo-secao">{titulo}</h3>
      <dl className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2.5 text-sm">
        {preenchidos.map(([rotulo, valor]) => (
          <Fragment key={rotulo}>
            <dt className="text-muted-foreground">{rotulo}</dt>
            <dd className="min-w-0 break-words">{valor}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  );
}

/** Um grupo do formulário de edição. */
export function GrupoDeCampos({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="vx-titulo-secao">{titulo}</h3>
      {children}
    </section>
  );
}

type Negocio = Pick<Database["public"]["Tables"]["deals"]["Row"], "id" | "title" | "status" | "stage_id" | "value" | "currency">;
type Etapa = Pick<Database["public"]["Tables"]["pipeline_stages"]["Row"], "id" | "name">;

/**
 * Um negócio na ficha, que abre a página dele. Eram cartões parados: para ver o negócio era
 * preciso fechar a ficha e procurá-lo no Pipeline.
 */
export function LinhaDeNegocio({ negocio: n, etapas }: { negocio: Negocio; etapas: Etapa[] }) {
  const { pathname, search } = useLocation();
  const etapa = etapas.find((e) => e.id === n.stage_id)?.name;
  return (
    <Link to={`/deals/${n.id}`} state={{ voltar: pathname + search }}
      className="flex min-h-row items-center gap-3 rounded-md px-2 py-2 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{n.title}</span>
        {etapa && <span className="block truncate text-xs text-muted-foreground">{etapa}</span>}
      </span>
      {(n.status ?? "open") !== "open" && <SeloDeNegocio status={n.status} />}
      <span className="shrink-0 text-sm tabular-nums">{formatarMoedaInteira(Number(n.value) || 0, n.currency || "BRL")}</span>
    </Link>
  );
}
