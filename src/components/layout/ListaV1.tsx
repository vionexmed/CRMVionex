import type { ReactNode } from "react";
import { X } from "@/components/icones";
import { cn } from "@/lib/utils";
import { formatarNumero } from "@/lib/formato";

/**
 * As peças de lista, num lugar só.
 *
 * Contatos, Empresas, Negócios, Orçamentos e Atividades repetem o mesmo
 * vocabulário: abas de visão com contagem, chips de filtro, iniciais no lugar
 * de foto, selo com ponto colorido e a faixa de indicadores no topo. Escritas
 * em cada tela, elas divergiriam no primeiro ajuste -- como aconteceu com as
 * barras de filtro antes de `BarraDeAcoes` existir.
 */

/* ── Abas de visão ─────────────────────────────────────────────────────────── */

export type Visao<T extends string> = {
  valor: T;
  rotulo: string;
  /** Quantos registros a visão traz. Zero não é escrito: uma fila de zeros é só ruído. */
  contagem?: number;
  /** `alerta` pinta a contagem de vermelho: "sem resposta há 3+ dias". */
  tom?: "normal" | "alerta" | "sucesso" | "perigo";
};

/**
 * Visões salvas de uma lista: Todos / Leads novos / Meus contatos…
 *
 * Abas e não um seletor porque as visões são poucas e a pessoa alterna entre
 * elas o dia todo; o número ao lado responde "tem algo aqui?" sem clicar.
 */
export function VisoesDaLista<T extends string>({
  visoes, valor, onChange, rotulo = "Visões da lista", extra, className, contagemEmChip = false,
}: {
  visoes: Visao<T>[];
  valor: T;
  onChange: (v: T) => void;
  rotulo?: string;
  /** Ação no fim da linha, como "+ Nova visão". */
  extra?: ReactNode;
  className?: string;
  /** Contagem numa pílula suave (Orçamentos); sem isto, número solto como nas demais listas. */
  contagemEmChip?: boolean;
}) {
  return (
    // `shrink-0`: com `overflow-x-auto` a altura mínima automática vira zero, e
    // numa página de altura fixa o flex-col esmagava as abas até sumirem.
    <div data-fiel className={cn("flex min-w-0 shrink-0 items-end gap-6 overflow-x-auto", className)}>
      <div role="tablist" aria-label={rotulo} className="flex min-w-max items-end gap-6">
        {visoes.map((v) => {
          const ativa = v.valor === valor;
          return (
            <button
              key={v.valor}
              type="button"
              role="tab"
              aria-selected={ativa}
              onClick={() => onChange(v.valor)}
              className={cn(
                "vx-control vx-aba flex min-h-10 items-center gap-2 whitespace-nowrap rounded px-0.5 text-sm transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              )}
            >
              {v.rotulo}
              {!!v.contagem && (
                <span className={cn(
                  "text-xs font-semibold tabular-nums",
                  contagemEmChip && "rounded-full px-1.5 py-0.5",
                  v.tom === "alerta" || v.tom === "perigo" ? "text-destructive" : v.tom === "sucesso" ? "text-success" : ativa ? "text-primary" : "text-muted-foreground",
                  contagemEmChip && (
                    v.tom === "perigo" ? "bg-destructive-soft"
                      : v.tom === "sucesso" ? "bg-success-soft"
                        : ativa ? "bg-accent" : "bg-secondary"
                  ),
                )}>
                  {formatarNumero(v.contagem)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {extra && <div className="ml-1 flex min-h-10 shrink-0 items-center">{extra}</div>}
    </div>
  );
}

/* ── Chips de filtro ───────────────────────────────────────────────────────── */

/**
 * Filtro aplicado à vista, removível com um clique.
 *
 * Ativo: fundo suave na cor de destaque. Neutro: contorno, para filtros de
 * atalho ainda não ligados ("Quentes", "Atividade atrasada").
 */
export function ChipDeFiltro({
  children, ativo = false, onClick, onRemover, rotuloRemover, className,
}: {
  children: ReactNode;
  ativo?: boolean;
  onClick?: () => void;
  onRemover?: () => void;
  /** Para leitor de tela: "Remover filtro de estágio". */
  rotuloRemover?: string;
  className?: string;
}) {
  const base = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border text-xs transition-colors";
  const cor = ativo
    ? "border-primary/40 bg-accent font-semibold text-accent-foreground"
    : "border-input bg-card text-foreground hover:bg-surface-2";
  if (onRemover) {
    return (
      <span className={cn(base, cor, "pl-3 pr-1", className)}>
        {onClick
          ? <button type="button" onClick={onClick} className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{children}</button>
          : children}
        <button
          type="button"
          onClick={onRemover}
          aria-label={rotuloRemover ?? "Remover filtro"}
          className="flex h-6 w-6 items-center justify-center rounded hover:bg-background/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo}
      className={cn(base, cor, "px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
      {children}
    </button>
  );
}

/* ── Iniciais ──────────────────────────────────────────────────────────────── */

/** "Hospital São Lucas" → "HS"; "Ana" → "AN". Ignora "Dr.", "Dra." e preposições. */
export function iniciais(nome: string | null | undefined): string {
  const palavras = (nome ?? "")
    .replace(/^(dra?|sr|sra)\.?\s+/i, "")
    .split(/\s+/)
    .filter((p) => p && !/^(de|da|do|das|dos|e)$/i.test(p));
  if (palavras.length === 0) return "?";
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[palavras.length - 1][0]).toUpperCase();
}

/**
 * Iniciais no lugar da foto. Redondo para PESSOA, quadrado para EMPRESA -- a
 * forma diz o que é antes do nome ser lido, numa tabela que mostra os dois.
 */
export function Iniciais({
  nome, forma = "pessoa", tamanho = "md", destaque = false, className,
}: {
  nome: string | null | undefined;
  forma?: "pessoa" | "empresa";
  tamanho?: "sm" | "md" | "lg";
  /** Tom da marca, para o dono do registro ou o usuário atual. */
  destaque?: boolean;
  className?: string;
}) {
  const dim = { sm: "h-6 w-6 text-xs", md: "h-8 w-8 text-xs", lg: "h-10 w-10 text-xs" }[tamanho];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center font-semibold tracking-normal",
        forma === "pessoa" ? "rounded-full" : "rounded border border-border",
        destaque ? "bg-accent text-accent-foreground" : forma === "pessoa" ? "bg-secondary text-neutral" : "bg-card text-neutral",
        dim, className,
      )}
    >
      {iniciais(nome)}
    </span>
  );
}

/* ── Selo com ponto ────────────────────────────────────────────────────────── */

export type Tom = "marca" | "sucesso" | "atencao" | "perigo" | "info" | "neutro";

/**
 * O texto só ganha cor quando PEDE AÇÃO (atenção, perigo). Nos outros estados a cor
 * fica no ponto: uma coluna inteira de letras coloridas não destaca nada.
 */
const TEXTO_DO_TOM: Record<Tom, string> = {
  marca: "text-foreground", sucesso: "text-foreground", info: "text-foreground",
  neutro: "text-foreground", atencao: "text-warning", perigo: "text-destructive",
};

const COR_DO_TOM: Record<Tom, { ponto: string; texto: string; fundo: string }> = {
  marca: { ponto: "bg-primary", texto: "text-primary", fundo: "bg-accent" },
  sucesso: { ponto: "bg-success-fill", texto: "text-success", fundo: "bg-success-soft" },
  atencao: { ponto: "bg-warning-fill", texto: "text-warning", fundo: "bg-warning-soft" },
  perigo: { ponto: "bg-destructive-fill", texto: "text-destructive", fundo: "bg-destructive-soft" },
  info: { ponto: "bg-info", texto: "text-info", fundo: "bg-info-soft" },
  neutro: { ponto: "bg-muted-foreground", texto: "text-muted-foreground", fundo: "bg-neutral-soft" },
};

/**
 * Estado em texto curto com um ponto à esquerda: "• Oportunidade", "• Vencido".
 *
 * `variante="pilula"` é o formato de ORIGEM ("• WhatsApp"): categoria e não
 * estado, então o texto fica neutro e sem caixa em volta.
 */
export function SeloComPonto({ tom = "neutro", children, variante = "texto", className }: {
  tom?: Tom;
  children: ReactNode;
  variante?: "texto" | "pilula" | "suave";
  className?: string;
}) {
  const c = COR_DO_TOM[tom];
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium",
      variante === "texto" && cn("text-sm font-normal", TEXTO_DO_TOM[tom]),
      variante === "pilula" && "font-normal text-foreground",
      variante === "suave" && cn("h-6 rounded px-2", c.fundo, c.texto),
      className,
    )}>
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", c.ponto)} />
      {children}
    </span>
  );
}
