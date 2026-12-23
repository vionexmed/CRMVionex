import { SeloComPonto, type Tom } from "@/components/layout/ListaV1";
import type { Orcamento } from "@/lib/api/orcamentos";
import { DIAS_DE_AVISO, diasParaVencer, situacaoDe, type Situacao } from "@/lib/orcamento-resumo";

const SELO: Record<Situacao, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
  enviado: { rotulo: "Enviado", tom: "marca" },
  aprovado: { rotulo: "Aprovado", tom: "sucesso" },
  recusado: { rotulo: "Recusado", tom: "perigo" },
  expirado: { rotulo: "Vencido", tom: "atencao" },
};

/**
 * A situação do orçamento. Para o enviado, diz o que mais ajuda quem espera a resposta:
 * vencer logo ganha de "Visto", porque é o que pede ação.
 *
 * O "3×" vem de `visualizacoes`; num banco sem a coluna o selo diz só "Visto".
 */
export function SeloDeOrcamento({ orcamento: o, className }: {
  orcamento: Pick<Orcamento, "status" | "valido_ate"> & { pergunta_em?: string | null; visto_em?: string | null; visualizacoes?: number | null };
  className?: string;
}) {
  const situacao = situacaoDe(o);
  // Pergunta sem resposta vem antes de tudo: é o cliente parado esperando.
  if (o.pergunta_em) return <SeloComPonto tom="atencao" className={className}>Tem dúvida</SeloComPonto>;
  if (situacao === "enviado") {
    const dias = diasParaVencer(o.valido_ate);
    if (dias !== null && dias <= DIAS_DE_AVISO) return <SeloComPonto tom="atencao" className={className}>{dias <= 0 ? "Vence hoje" : "Vence amanhã"}</SeloComPonto>;
    if (o.visto_em) return <SeloComPonto tom="marca" className={className}>Visto{Number(o.visualizacoes) > 1 ? ` ${Number(o.visualizacoes)}×` : ""}</SeloComPonto>;
  }
  return <SeloComPonto tom={SELO[situacao].tom} className={className}>{SELO[situacao].rotulo}</SeloComPonto>;
}
