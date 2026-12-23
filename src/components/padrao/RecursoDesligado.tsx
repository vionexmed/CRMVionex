import { LINK_DE_AJUDA } from "@/components/layout/navegacao";
import { Button } from "@/components/ui/button";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import type { Recurso } from "@/lib/api/acesso";
import { BarraDeMensagem } from "./BarraDeMensagem";

const FRASE: Record<Recurso | "ia", string> = {
  whatsapp: "O WhatsApp está desligado para a sua empresa.", instagram: "O Instagram está desligado para a sua empresa.",
  email: "O e-mail está desligado para a sua empresa.", ligacao: "As ligações estão desligadas para a sua empresa.",
  orcamento: "O orçamento por link está desligado para a sua empresa.", api: "A API está desligada para a sua empresa.",
  ia: "A IA não está no plano da sua empresa.",
};

const falarComOSuporte = <Button asChild variant="ghost" size="sm"><a href={LINK_DE_AJUDA}>Falar com o suporte</a></Button>;

/** Diz por que a parte da tela que usa este recurso não funciona. */
export function AvisoDeDesligado({ recurso, className }: { recurso: Recurso | "ia"; className?: string }) {
  return <BarraDeMensagem tom="atencao" className={className} acao={falarComOSuporte}>{FRASE[recurso]}</BarraDeMensagem>;
}

/** O aviso, só quando o recurso está mesmo desligado. */
export function SeDesligado({ recurso, className }: { recurso: Recurso; className?: string }) {
  return useRecursoDesligado(recurso) ? <AvisoDeDesligado recurso={recurso} className={className} /> : null;
}
