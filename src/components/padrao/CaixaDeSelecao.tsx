import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/**
 * A caixa que marca linhas de uma lista, igual em todas as tabelas.
 *
 * Três estados (marcada, desmarcada, parcial): no cabeçalho, "algumas linhas" não é nem
 * tudo nem nada. A da linha é a `subtle` do DataGrid do Fluent: aparece sob o cursor, no
 * foco ou enquanto houver seleção (`data-selecionando` na tabela, regra no index.css).
 * A área de clique passa dos 16px do desenho: 32px, e 44px no toque.
 */
export function CaixaDeSelecao({ estado, onChange, rotulo, cabecalho = false }: {
  estado: boolean | "parcial";
  onChange: () => void;
  rotulo: string;
  /** A do cabeçalho fica sempre visível. */
  cabecalho?: boolean;
}) {
  return (
    <Checkbox
      checked={estado === "parcial" ? "indeterminate" : estado}
      onCheckedChange={onChange}
      onClick={(e) => e.stopPropagation()}
      aria-label={rotulo}
      className={cn("relative block after:absolute after:-inset-2 max-md:after:-inset-3.5", !cabecalho && "vx-caixa-de-linha")}
    />
  );
}
