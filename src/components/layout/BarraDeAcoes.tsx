import { cn } from "@/lib/utils";

/**
 * As duas faixas que ficam entre o cabeçalho e a lista.
 *
 * Estavam escritas à mão em sete lugares, com medidas que já divergiam: o
 * painel de filtro usava `bg-muted/30` e a barra de seleção `bg-muted/50`, e as
 * duas cravavam `rounded-lg` em vez do raio do token — que agora é outro.
 *
 * Não são a mesma coisa e por isso são dois componentes: o filtro é um painel
 * que aparece por escolha e some, a seleção é um estado que interrompe a
 * leitura da lista. O que compartilham é a posição e a moldura.
 */

export function BarraDeFiltros({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-wrap items-end gap-x-3 gap-y-4 vx-respiro rounded-lg bg-card shadow-card",
        // No celular cada campo ocupa a linha: 160px fixos deixavam um degrau torto à direita.
        "max-sm:[&>div]:w-full max-sm:[&_[role=combobox]]:w-full max-sm:[&_input]:w-full",
        className,
      )}
      // O painel aparece e some com um botão. Sem `role`/`aria-label`, quem usa
      // leitor de tela ouve um punhado de campos sem saber que são filtros.
      role="group"
      aria-label="Filtros da lista"
    >
      {children}
    </div>
  );
}

export function BarraDeSelecao({
  quantidade,
  /** "contato" / "contatos" — o plural é decidido aqui, não em cada tela. */
  substantivo,
  substantivoPlural,
  onLimpar,
  children,
  className,
}: {
  quantidade: number;
  substantivo: string;
  substantivoPlural?: string;
  onLimpar?: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  if (quantidade === 0) return null;
  const plural = substantivoPlural ?? `${substantivo}s`;

  return (
    <div
      className={cn(
        // Cor de destaque em vez de cinza: a seleção é um ESTADO, e a faixa
        // precisa dizer isso sem depender de o usuário lembrar que marcou algo.
        "flex shrink-0 flex-wrap items-center gap-2 rounded-lg bg-accent px-[var(--respiro)] py-2",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <span className="mr-2 text-sm font-semibold text-accent-foreground">
        {quantidade} {quantidade === 1 ? substantivo : plural}
      </span>
      {children}
      {onLimpar && (
        // Sair da seleção sem precisar desmarcar um por um. Faltava nas quatro
        // telas: com trinta linhas marcadas, a única saída era recarregar.
        <button
          type="button"
          onClick={onLimpar}
          className="vx-control ml-auto min-h-8 px-2 text-sm text-primary transition-colors hover:underline"
        >
          Limpar seleção
        </button>
      )}
    </div>
  );
}
