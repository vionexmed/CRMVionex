import { useId, type ReactNode } from "react";
import { CheckCircle2, Circle } from "@/components/icones";
import { Checkbox } from "@/components/ui/checkbox";
import { formatarMoeda, formatarNumero } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { ItemDaProposta } from "@/lib/api/orcamento-publico";

/** Os itens: o que vem junto, a opção que a pessoa escolhe e o que ela pode acrescentar. */
export function Itens({ itens, moeda, respondido, faltaEscolher, aoMarcar }: {
  itens: ItemDaProposta[]; moeda: string;
  /** Depois da resposta, só aparece o que ficou. */
  respondido: boolean;
  faltaEscolher: boolean;
  aoMarcar: (id: string, marcado: boolean) => void;
}) {
  const nome = useId();
  const de = (tipo: ItemDaProposta["tipo"]) => itens.filter((i) => i.tipo === tipo);
  if (respondido) return <Bloco titulo="Itens">{itens.filter((i) => i.escolhido).map((i) => <li key={i.id} className={LINHA}><Conteudo item={i} moeda={moeda} /></li>)}</Bloco>;
  const [incluidos, alternativas, opcionais] = [de("incluido"), de("alternativa"), de("opcional")];
  return (
    <>
      {incluidos.length > 0 && <Bloco titulo={alternativas.length + opcionais.length > 0 ? "O que está incluído" : "Itens"}>{incluidos.map((i) => <li key={i.id} className={LINHA}><Conteudo item={i} moeda={moeda} /></li>)}</Bloco>}
      {alternativas.length > 0 && (
        <Bloco titulo="Escolha uma opção" id="opcoes" apoio={faltaEscolher ? "Escolha uma para aprovar." : undefined}>
          {alternativas.map((i) => (
            <li key={i.id}>
              <label className={cn(LINHA, ESCOLHA, i.escolhido && "bg-accent")}>
                <input type="radio" name={nome} checked={i.escolhido} onChange={() => aoMarcar(i.id, true)} className="sr-only" />
                {i.escolhido ? <CheckCircle2 filled aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" /> : <Circle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />}
                <Conteudo item={i} moeda={moeda} />
              </label>
            </li>
          ))}
        </Bloco>
      )}
      {opcionais.length > 0 && (
        <Bloco titulo="Quer incluir?">
          {opcionais.map((i) => (
            <li key={i.id}>
              <label className={cn(LINHA, ESCOLHA, i.escolhido && "bg-accent")}>
                <Checkbox checked={i.escolhido} onCheckedChange={(v) => aoMarcar(i.id, v === true)} className="mt-0.5 h-5 w-5" />
                <Conteudo item={i} moeda={moeda} soma />
              </label>
            </li>
          ))}
        </Bloco>
      )}
    </>
  );
}

const LINHA = "flex items-start gap-3 px-4 py-4 sm:px-6";
const ESCOLHA = "cursor-pointer transition-colors hover:bg-surface-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-ring";

function Bloco({ titulo, apoio, id, children }: { titulo: string; apoio?: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={titulo} className="scroll-mt-4 overflow-hidden rounded-xl bg-card shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 pb-1 pt-4 sm:px-6 sm:pt-5">
        <h2 className="vx-titulo-secao">{titulo}</h2>
        {apoio && <p className="text-sm text-warning">{apoio}</p>}
      </div>
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

function Conteudo({ item: i, moeda, soma = false }: { item: ItemDaProposta; moeda: string; soma?: boolean }) {
  const varios = i.quantidade !== 1;
  return (
    <>
      {i.foto && <img src={i.foto} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-lg bg-surface-2 object-cover" />}
      <span className="block min-w-0 flex-1">
        <span className="block break-words font-semibold">{i.nome}</span>
        {i.descricao && <span className="mt-0.5 block whitespace-pre-line break-words text-sm text-muted-foreground">{i.descricao}</span>}
        {(varios || i.desconto > 0) && (
          <span className="mt-1 block text-sm tabular-nums text-muted-foreground">
            {varios && `${formatarNumero(i.quantidade)} × ${formatarMoeda(i.preco_unit, moeda)}${i.unidade && i.unidade !== "un" ? ` por ${i.unidade}` : ""}`}
            {i.desconto > 0 && <span className="block text-success">{formatarMoeda(i.desconto, moeda)} de desconto</span>}
          </span>
        )}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{soma && "+ "}{formatarMoeda(i.total, moeda)}</span>
    </>
  );
}
