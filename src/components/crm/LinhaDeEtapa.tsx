import { ChevronDown, ChevronUp, Trash2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { corDaEtapa } from "@/components/negocios/sinais";
import { cn } from "@/lib/utils";

/**
 * Uma etapa de funil, editável: nome, probabilidade e posição.
 *
 * Havia dois editores de etapa e nenhum era completo; hoje a tela é uma só
 * (Configurações → Funis). A cor NÃO se edita: ela vem da posição (`corDaEtapa`),
 * igual no quadro, no Painel e nos relatórios. Existia um seletor de cor aqui, mas o
 * quadro ignorava o valor: era um controle que não fazia nada onde mais importava.
 */

/**
 * Valor gravado em `pipeline_stages.color`. A coluna existe no banco e nenhuma tela a
 * lê; fica num lugar só para o dia em que alguém precisar dela.
 */
export const COR_PADRAO_DE_ETAPA = "#94a3b8";

export type EtapaEditavel = {
  id?: string;
  name: string;
  win_probability: number;
  order?: number;
};

export function LinhaDeEtapa({
  etapa,
  indice,
  total,
  onChange,
  onSalvar,
  onRemover,
  onMover,
  className,
}: {
  etapa: EtapaEditavel;
  indice: number;
  total: number;
  onChange: (mudanca: Partial<EtapaEditavel>) => void;
  /**
   * Chamado ao sair do campo. Existe para a tela de Configurações, que grava
   * cada etapa direto no banco -- sem isto seria um `update` por caractere
   * digitado. Quem edita rascunho em lote não passa nada e salva no fim.
   */
  onSalvar?: () => void;
  /** Ausente quando remover não faz sentido (última etapa, por exemplo). */
  onRemover?: () => void;
  /** Ausente quando a ordem vem da posição no array. */
  onMover?: (direcao: "cima" | "baixo") => void;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2 rounded-md border border-border p-2", className)}>
      {onMover && (
        <div className="flex shrink-0 flex-col">
          {/* Eram os caracteres ▲▼ como texto: não tinham nome acessível, e o
              alvo de clique era do tamanho da letra. */}
          <button
            type="button"
            onClick={() => onMover("cima")}
            disabled={indice === 0}
            aria-label={`Mover ${etapa.name || `etapa ${indice + 1}`} para cima`}
            className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMover("baixo")}
            disabled={indice === total - 1}
            aria-label={`Mover ${etapa.name || `etapa ${indice + 1}`} para baixo`}
            className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <span aria-hidden="true" className={cn("mx-1.5 h-2.5 w-2.5 shrink-0 rounded-full", corDaEtapa(indice, total))} />

      <Input
        value={etapa.name}
        onChange={(e) => onChange({ name: e.target.value })}
        onBlur={onSalvar}
        placeholder={`Etapa ${indice + 1}`}
        aria-label={`Nome da etapa ${indice + 1}`}
        className="flex-1"
      />

      <div className="flex shrink-0 items-center gap-1">
        <Input
          type="number"
          min={0}
          max={100}
          value={etapa.win_probability}
          onChange={(e) => {
            // Limitado na entrada, não só no atributo: `min`/`max` do HTML não
            // impedem digitar 500, só marcam o campo como inválido.
            const n = Number(e.target.value);
            onChange({ win_probability: Math.max(0, Math.min(100, isNaN(n) ? 0 : n)) });
          }}
          onBlur={onSalvar}
          aria-label={`Probabilidade de ganho da etapa ${etapa.name || indice + 1}, em porcento`}
          className="w-16 text-center"
        />
        <span className="text-xs text-muted-foreground">%</span>
      </div>

      {onRemover && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={onRemover}
          aria-label={`Remover etapa ${etapa.name || indice + 1}`}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
