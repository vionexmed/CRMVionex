import { TipoIcone } from "@/components/icones";
import { cn } from "@/lib/utils";

/**
 * Controle segmentado: trilho cinza, opção escolhida em pastilha branca.
 *
 * Existiam quatro cópias deste bloco — Contatos, Empresas, Negócios e Atividades
 * — e elas já haviam divergido: `rounded-lg`/`rounded-md` contra
 * `rounded-md`/`rounded`, `px-2 sm:px-3 py-1.5` contra `px-2 py-1` contra
 * `px-3 py-1.5`. A de Atividades ainda perdeu o `aria-label` e o rótulo.
 *
 * Nenhuma anunciava seleção para leitor de tela: quatro controles de escolha e
 * zero `aria-pressed`.
 */

export type OpcaoSegmento<T extends string> = {
  valor: T;
  rotulo: string;
  icone?: TipoIcone;
};

export function SegmentedControl<T extends string>({
  opcoes,
  valor,
  onChange,
  /** Nome do grupo, para leitor de tela. Ex.: "Visualização". */
  rotuloGrupo,
  /** No celular só a opção escolhida mostra o nome; as outras ficam no ícone. */
  compactoNoCelular = true,
  className,
}: {
  opcoes: OpcaoSegmento<T>[];
  valor: T;
  onChange: (v: T) => void;
  rotuloGrupo: string;
  compactoNoCelular?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={rotuloGrupo}
      className={cn(
        "vx-segmento flex min-h-control max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-lg p-0.5",
        className,
      )}
    >
      {opcoes.map(({ valor: v, rotulo, icone: Icone }) => {
        const ativo = v === valor;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            // `aria-pressed` é o que faz um botão de alternância ser anunciado
            // como selecionado. Nenhuma das quatro cópias tinha.
            aria-pressed={ativo}
            aria-label={`${rotuloGrupo} ${rotulo}`}
            className={cn(
              "vx-control flex min-w-8 shrink-0 items-center justify-center gap-2 px-3 text-sm transition-colors duration-100",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              "rounded-[10px]",
              ativo ? "vx-segmento-ativo font-semibold text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icone && <Icone className="h-4 w-4 shrink-0" />}
            <span className={compactoNoCelular && Icone && !ativo ? "hidden sm:inline" : undefined}>
              {rotulo}
            </span>
          </button>
        );
      })}
    </div>
  );
}
