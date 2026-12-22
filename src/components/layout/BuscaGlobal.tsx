import { type ReactNode } from "react";
import { Search, X } from "@/components/icones";
import { cn } from "@/lib/utils";
import { Iniciais } from "./ListaV1";
import { normalizar } from "./useBuscaGlobal";
import { ID_DA_LISTA_DE_BUSCA, useCampoDeBusca, type CampoDeBusca, type OpcaoDaBusca } from "./useCampoDeBusca";

/** O atalho como ele é no teclado de quem usa: ⌘K no Mac, Ctrl K nos demais. */
const ATALHO = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

/** O trecho que casa com o termo, em negrito (sem acento e sem caixa, como a busca). */
export function trechoEmDestaque(texto: string, termo: string): ReactNode {
  const alvo = normalizar(termo.trim());
  if (!alvo) return texto;
  let norma = "";
  const mapa: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const n = normalizar(texto[i]);
    norma += n;
    for (let k = 0; k < n.length; k++) mapa.push(i);
  }
  const pos = norma.indexOf(alvo);
  if (pos < 0) return texto;
  const ini = mapa[pos];
  const fim = mapa[pos + alvo.length - 1] + 1;
  return <>{texto.slice(0, ini)}<strong className="font-semibold">{texto.slice(ini, fim)}</strong>{texto.slice(fim)}</>;
}

function Opcao({ op, i, ativa, busca }: { op: OpcaoDaBusca; i: number; ativa: boolean; busca: CampoDeBusca }) {
  const Icone = op.icone;
  return (
    <div id={`busca-op-${op.id}`} role="option" aria-selected={ativa} tabIndex={-1}
      onClick={op.aoEscolher} onMouseMove={() => { if (!ativa) busca.setAtivo(i); }}
      ref={ativa ? (el) => el?.scrollIntoView?.({ block: "nearest" }) : undefined}
      className={cn("flex min-h-9 cursor-pointer items-center gap-2.5 rounded px-2 py-1", ativa && "bg-secondary", !op.tipo && "text-primary")}>
      <span className="flex w-6 shrink-0 justify-center">
        {op.forma ? <Iniciais nome={op.titulo} forma={op.forma} tamanho="sm" />
          : Icone ? <Icone aria-hidden="true" className={cn("h-5 w-5", op.tipo && "text-muted-foreground")} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm" title={op.titulo}>{op.destacar ? trechoEmDestaque(op.titulo, busca.term) : op.titulo}</span>
        {op.apoio && <span className="block truncate text-xs text-muted-foreground" title={op.apoio}>{op.destacar ? trechoEmDestaque(op.apoio, busca.term) : op.apoio}</span>}
      </span>
      {op.tipo && <span className="shrink-0 text-xs text-muted-foreground">{op.tipo}</span>}
    </div>
  );
}

function Painel({ busca }: { busca: CampoDeBusca }) {
  const { secoes, ativo, term, semResultado, dica, falhas, temHistorico, limparHistorico, tentarDeNovo } = busca;
  const acao = "rounded px-2 py-1 text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  let indice = -1;
  return (
    // `mousedown` não pode tirar o foco do campo: sem isto o painel fechava antes de o
    // clique chegar na opção.
    <div onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-x-0 top-full z-50 mt-1 max-h-[min(70dvh,35rem)] overflow-y-auto rounded-menu bg-popover p-1 text-popover-foreground shadow-pop">
      {semResultado && <div className="px-2 pb-1 pt-3">
        <p className="text-sm font-semibold">Nenhum resultado para “{term}”</p>
        <p className="mt-1 text-xs text-muted-foreground">Confira a grafia ou tente só parte do nome, do e-mail ou do domínio.</p>
      </div>}
      <div id={ID_DA_LISTA_DE_BUSCA} role="listbox" aria-label="Resultados da busca">
        {secoes.map((sec) => (
          <div key={sec.id} role="group" aria-label={sec.rotulo}>
            <p aria-hidden="true" className="px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground">{sec.rotulo}</p>
            {sec.carregando && <div aria-hidden="true" className="space-y-1 px-2 pb-1"><div className="vx-shimmer h-8 rounded" /><div className="vx-shimmer h-8 w-4/5 rounded" /></div>}
            {sec.erro && <p className="px-2 py-1 text-xs text-muted-foreground">{sec.erro}</p>}
            {sec.opcoes.map((op) => { indice += 1; return <Opcao key={op.id} op={op} i={indice} ativa={indice === ativo} busca={busca} />; })}
          </div>
        ))}
      </div>
      {dica && <p className="px-2 py-2 text-xs text-muted-foreground">{dica}</p>}
      {falhas.length > 0 && <div role="alert"><button type="button" onClick={tentarDeNovo} className={acao}>Tentar novamente</button></div>}
      {!term && temHistorico && <button type="button" onClick={limparHistorico} className={acao}>Limpar recentes</button>}
    </div>
  );
}

/**
 * A busca do CRM, no centro da barra superior: páginas, contatos, empresas e negócios.
 * Focar abre o painel logo abaixo do campo, sem tirar a pessoa da tela onde está.
 */
export function BuscaGlobal() {
  const busca = useCampoDeBusca();
  const { aberta, termo, setTermo, abrir, fechar, campoRef, ativoId, aoTeclar, anuncio } = busca;
  return (
    <div role="search" className="relative w-full" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) fechar(); }}>
      <div className="vx-busca flex h-8 items-center gap-2 rounded-md pl-2.5 pr-1.5">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input ref={campoRef} type="text" role="combobox" aria-label="Buscar no CRM" aria-expanded={aberta} aria-controls={ID_DA_LISTA_DE_BUSCA}
          aria-autocomplete="list" aria-activedescendant={ativoId} aria-keyshortcuts="Control+K Meta+K" autoComplete="off" spellCheck={false} maxLength={200}
          placeholder="Buscar" value={termo} onFocus={abrir} onClick={abrir}
          onChange={(e) => { setTermo(e.target.value); abrir(); }} onKeyDown={aoTeclar}
          className="h-full min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted-foreground" />
        {termo
          ? <button type="button" aria-label="Limpar busca" onClick={() => { setTermo(""); campoRef.current?.focus(); }}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden="true" className="h-3.5 w-3.5" />
            </button>
          : <kbd aria-hidden="true" className="shrink-0 pr-1 font-sans text-xs text-muted-foreground">{ATALHO}</kbd>}
      </div>
      <p role="status" aria-live="polite" className="sr-only">{anuncio}</p>
      {aberta && <Painel busca={busca} />}
    </div>
  );
}
