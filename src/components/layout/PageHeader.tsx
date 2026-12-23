import type { MouseEvent, ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft } from "@/components/icones";
import { comLicenca } from "@/lib/ficha-aberta";
import { formatarNumero, pluralizar } from "@/lib/formato";

/**
 * A contagem viva da tela — o número, separado do texto que o explica.
 *
 * Existia porque `description` carregava DUAS informações incompatíveis: nove
 * telas montavam contagem por template string (`${n} contatos cadastrados`) e
 * seis escreviam texto fixo, lido uma vez na vida. Iam para o mesmo slot, com o
 * mesmo tamanho e a mesma cor apagada — ou seja, o número, que muda toda hora e
 * é o dado, estava formatado como ajuda.
 *
 * O plural sai de `unidade` com "s", que resolve contato/contatos,
 * empresa/empresas e sequência/sequências. `plural` existe para o que não segue
 * a regra — "negócio no funil" vira "negócios no funil", não "negócio no funils".
 */
export type Contagem = {
  valor: number;
  /** No singular. */
  unidade: string;
  /** Só quando o plural não é `unidade + "s"`. */
  plural?: string;
};

interface PageHeaderProps {
  title: string;
  /** Texto fixo que explica a tela. Nunca contagem — para isso existe `contagem`. */
  description?: string;
  contagem?: Contagem;
  actions?: ReactNode;
  meta?: ReactNode;
  /**
   * Para onde esta tela volta. Só em subpágina: tela que está na lateral não tem
   * "voltar", porque não se chegou a ela por outra.
   */
  voltar?: { para: string; rotulo: string };
}

/** O caminho de volta, acima do título. Diz PARA ONDE volta, e não só "Voltar". */
export function LinkVoltar({ para, rotulo, className = "" }: { para: string; rotulo: string; className?: string }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  // Quem veio da lista VOLTA pelo histórico: ela reaparece na mesma linha e na mesma página.
  // Navegar para o endereço dela abriria uma lista nova, do topo. Por link, vai ao endereço.
  const veioDeLa = (state as { voltar?: string } | null)?.voltar === para;
  const aoClicar = (e: MouseEvent) => {
    const temOnde = (window.history.state as { idx?: number } | null)?.idx;
    if (!veioDeLa || !temOnde || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    comLicenca(() => navigate(-1));
  };
  return (
    <Link data-fiel to={para} onClick={aoClicar} className={`-ml-1.5 inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}>
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />{rotulo}
    </Link>
  );
}

export function PageHeader({
  title,
  description,
  contagem,
  actions,
  meta,
  voltar,
}: PageHeaderProps) {
  const unidade = contagem
    ? pluralizar(contagem.valor, contagem.unidade, contagem.plural)
    : null;

  return (
    /*
     * PADRÃO DA PLATAFORMA: título de 24px em negrito, subtítulo cinza logo
     * abaixo e a ação primária à direita, no topo. Sem régua embaixo e sem
     * barra superior acima -- este é o cabeçalho da tela.
     *
     * A contagem não fica mais colada ao título como número solto: vira o
     * contador discreto "N resultados", o mesmo que a barra de ferramentas das
     * listas mostra ao lado da busca.
     */
    <header data-fiel className="mb-2 shrink-0">
      {voltar && <LinkVoltar {...voltar} className="-mt-2 mb-1" />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="vx-titulo-tela break-words">{title}</h1>
            {contagem && (
              // `tabular-nums` porque o número muda sob os olhos -- sem largura
              // fixa de dígito, o total "pula" a cada filtro aplicado.
              <span className="text-sm tabular-nums text-muted-foreground">
                {formatarNumero(contagem.valor)} {contagem.valor === 1 ? "resultado" : "resultados"}
                <span className="sr-only"> ({unidade})</span>
              </span>
            )}
          </div>
          {description && <p className="vx-subtitulo-tela">{description}</p>}
          {meta && <div className="mt-2">{meta}</div>}
        </div>

        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
    </header>
  );
}
