import type { ComponentType, ReactNode } from "react";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { LINK_DE_AJUDA } from "@/components/layout/navegacao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useAcesso } from "@/hooks/queries/useAcesso";
import type { Recurso } from "@/lib/api/acesso";

export type EstadoIntegracao = "ativo" | "disponivel";

export function SeloDeIntegracao({ estado }: { estado: EstadoIntegracao }) {
  return <SeloComPonto tom={estado === "ativo" ? "sucesso" : "neutro"} className="shrink-0">{estado === "ativo" ? "Conectado" : "Desconectado"}</SeloComPonto>;
}

/** Um cartão da grade de Conexões, com o estado visível antes do clique. */
export function CartaoDeIntegracao({ icone: Icone, nome, descricao, estado, acoes, nota, aoAlternar, recurso }: {
  icone: ComponentType<{ className?: string }>;
  nome: string;
  /** Ausente enquanto ainda não se sabe se está conectada. */
  descricao?: string;
  estado: EstadoIntegracao;
  acoes: ReactNode;
  /** Aviso que muda o que fazer agora (credencial vencendo). */
  nota?: ReactNode;
  /** Liga e desliga o que JÁ está configurado. Ausente: ainda não há o que desligar. */
  aoAlternar?: (ligado: boolean) => void;
  /** O recurso que o dono da plataforma pode desligar: aí o cartão só conta isso. */
  recurso?: Recurso;
}) {
  const desligado = useAcesso().desligados.some((d) => d === recurso);
  const ativo = estado === "ativo" && !desligado;
  return (
    // `min-h` e `mt-auto` no rodapé: os botões da fileira ficam na mesma altura, com qualquer descrição.
    <Card className="flex min-h-44 flex-col">
      <CardContent className="flex flex-1 flex-col gap-3 pt-[var(--respiro)]">
        <div className="flex items-start justify-between gap-2">
          <Icone className="h-10 w-10 shrink-0" />
          {aoAlternar && !desligado
            ? <Switch checked={ativo} onCheckedChange={aoAlternar} aria-label={ativo ? `Desativar ${nome}` : `Ativar ${nome}`} className="mt-0.5 shrink-0" />
            : desligado ? <SeloComPonto className="shrink-0">Desligado</SeloComPonto>
            : ativo && <SeloDeIntegracao estado={estado} />}
        </div>
        <div className="min-w-0">
          <h2 className="vx-titulo-item">{nome}</h2>
          {desligado ? <p className="mt-0.5 text-sm text-muted-foreground">Não está disponível para a sua empresa</p>
            : descricao === undefined ? <Skeleton className="mt-1.5 h-4 w-4/5" /> : <p className="mt-0.5 text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {!desligado && nota}
        <div className="mt-auto flex min-h-control flex-wrap items-center gap-2">
          {desligado ? <Button asChild variant="outline" size="sm"><a href={LINK_DE_AJUDA}>Falar com o suporte</a></Button> : acoes}
        </div>
      </CardContent>
    </Card>
  );
}
