import * as React from "react";
import { Loader2 } from "@/components/icones";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export interface ConfirmarExclusaoProps {
  aberto: boolean;
  /** Pergunta com o nome do que será apagado: `Excluir o funil "Vendas"?`. */
  titulo: string;
  /** O que vai embora junto e o que fica. */
  children?: React.ReactNode;
  /** Verbo do botão. Padrão: "Excluir". */
  rotulo?: string;
  /** Motivo que impede a exclusão; aparece no lugar da descrição e desliga o botão. */
  impedimento?: string | null;
  onConfirmar: () => Promise<unknown> | void;
  onFechar: () => void;
}

/**
 * A única confirmação de exclusão do sistema.
 *
 * O foco começa em "Cancelar": Enter por reflexo não pode apagar nada, e é a
 * recomendação do Fluent para ação destrutiva.
 */
export function ConfirmarExclusao(props: ConfirmarExclusaoProps) {
  const { aberto, onConfirmar, onFechar } = props;
  const { titulo, children, rotulo = "Excluir", impedimento } = useEnquantoAberto(aberto, props);
  const [ocupado, setOcupado] = React.useState(false);
  const cancelar = React.useRef<HTMLButtonElement>(null);

  const confirmar = async () => {
    setOcupado(true);
    try {
      await onConfirmar();
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o && !ocupado) onFechar(); }}>
      <DialogContent
        className="sm:max-w-md"
        onOpenAutoFocus={(e) => { e.preventDefault(); cancelar.current?.focus(); }}
      >
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{impedimento ?? children ?? "Esta ação não pode ser desfeita."}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button ref={cancelar} variant="outline" onClick={onFechar} disabled={ocupado}>
            {impedimento ? "Fechar" : "Cancelar"}
          </Button>
          {!impedimento && (
            <Button variant="destructive" onClick={confirmar} disabled={ocupado}>
              {ocupado && <Loader2 aria-hidden="true" className="animate-spin" />}
              {rotulo}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
