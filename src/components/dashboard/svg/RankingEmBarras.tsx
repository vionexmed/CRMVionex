import { formatarNumero } from "@/lib/formato";
import { BarRow } from "./BarRow";

/**
 * Lista de barras de uma medida só.
 *
 * A chave é a POSIÇÃO, e não o nome: enquanto o catálogo não chega todo item se chama
 * "Produto", e duas pessoas podem ter o mesmo nome. Com chave repetida o React deixava
 * linhas fantasma na tela quando os nomes de verdade chegavam.
 */
export function RankingEmBarras({ itens, unidade, cores, parte = false, formatar = formatarNumero }: {
  itens: { nome: string; valor: number }[];
  /** Singular e plural: ["venda", "vendas"]. */
  unidade?: [string, string];
  /** Uma cor por linha, para etapas em ordem. Sem isto, a cor de destaque. */
  cores?: string[];
  /** Mostra a parte de cada linha no total. */
  parte?: boolean;
  formatar?: (v: number) => string;
}) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  const total = itens.reduce((s, i) => s + i.valor, 0);
  return (
    <ul className="space-y-3">
      {itens.map((i, n) => (
        <li key={n}>
          <BarRow
            rotulo={i.nome}
            max={max}
            formatar={formatar}
            apoio={[unidade && (i.valor === 1 ? unidade[0] : unidade[1]), parte && total > 0 && `· ${Math.round((i.valor / total) * 100)}%`].filter(Boolean).join(" ")}
            valores={[{ nome: i.nome, valor: i.valor, cor: cores?.[Math.min(n, cores.length - 1)] ?? "hsl(var(--primary))" }]}
          />
        </li>
      ))}
    </ul>
  );
}
