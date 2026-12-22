import { ChevronLeft, ChevronRight } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { formatarNumero, pluralizar } from "@/lib/formato";

/**
 * Navegação entre páginas de uma lista.
 *
 * AS SETAS FICAM AO LADO DOS NÚMEROS, e não no canto.
 *
 * Com `justify-between` o texto ficava à esquerda e as setas no canto inferior
 * direito, longe do número que elas mudam e embaixo dos avisos do sistema, que
 * aparecem exatamente ali.
 *
 * Estava duplicado em Contatos e Empresas, com o mesmo defeito nos dois.
 */
export function Paginacao({
  pagina,
  totalPaginas,
  total,
  unidade,
  plural,
  onMudar,
}: {
  /** Base ZERO, como o estado das telas. O rótulo soma 1. */
  pagina: number;
  totalPaginas: number;
  /** Total de registros, para dizer o tamanho da lista. */
  total?: number;
  /** No singular: "contato", "empresa". */
  unidade?: string;
  plural?: string;
  onMudar: (pagina: number) => void;
}) {
  // Uma página só não é navegação -- é ruído com dois botões desabilitados.
  if (totalPaginas <= 1) return null;

  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        disabled={pagina === 0}
        onClick={() => onMudar(pagina - 1)}
        aria-label="Página anterior"
      >
        <ChevronLeft />
      </Button>

      {/* `tabular-nums` porque o número muda sob os olhos: sem largura fixa de
          dígito, o rótulo se alarga ao passar de 9 para 10 e as setas pulam de
          lugar no meio do clique. */}
      <span className="text-sm tabular-nums text-muted-foreground">
        Página {pagina + 1} de {totalPaginas}
        {total !== undefined && unidade && (
          <> · {formatarNumero(total)} {pluralizar(total, unidade, plural)}</>
        )}
      </span>

      <Button
        variant="ghost"
        size="icon"
        disabled={pagina >= totalPaginas - 1}
        onClick={() => onMudar(pagina + 1)}
        aria-label="Próxima página"
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
