import { Sparkles } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { useAgente, useRecorteDoAgente } from "./agente";

/** Abre o agente ao lado, já sabendo o que a tela mostra (`recorte`). Some para quem não tem a IA. */
export function BotaoDoAgente({ recorte }: { recorte: string }) {
  const { ligado, aberto, abrir, fechar } = useAgente();
  useRecorteDoAgente(ligado ? recorte : null);
  if (!ligado) return null;
  return (
    <Button variant="outline" aria-pressed={aberto} onClick={aberto ? fechar : abrir}>
      <Sparkles aria-hidden="true" filled className="text-primary" />Perguntar ao agente
    </Button>
  );
}
