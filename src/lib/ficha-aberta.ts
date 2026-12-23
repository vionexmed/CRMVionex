/**
 * A ficha encaixada ao lado da página. Com ela aberta, a lista e o menu continuam clicáveis,
 * então quem leva para outro lugar pede passagem aqui: com algo digitado, a ficha pergunta antes.
 */
type Saida = (depois?: () => void) => void;
let atual: Saida | null = null;

/** Faz `ir` agora, ou depois que a pessoa aceitar descartar o que escreveu na ficha. */
export const comLicenca = (ir: () => void) => { if (atual) atual(ir); else ir(); };

/** Cabe UMA ficha ao lado: a que chega fecha a anterior. Devolve como desocupar. */
export function ocuparOLado(saida: Saida): () => void {
  const anterior = atual;
  atual = saida;
  anterior?.();
  return () => { if (atual === saida) atual = null; };
}
