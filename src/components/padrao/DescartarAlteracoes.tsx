import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

/** Perguntado ao fechar um formulário com coisa digitada. O foco começa em continuar: Enter por reflexo não apaga nada. */
export function DescartarAlteracoes({ aberto, onContinuar, onDescartar }: {
  aberto: boolean;
  onContinuar: () => void;
  onDescartar: () => void;
}) {
  const continuar = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) onContinuar(); }}>
      <DialogContent className="sm:max-w-md" onOpenAutoFocus={(e) => { e.preventDefault(); continuar.current?.focus(); }}>
        <DialogHeader>
          <DialogTitle>Descartar alterações?</DialogTitle>
          <DialogDescription>O que você preencheu ainda não foi salvo.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onDescartar}>Descartar</Button>
          <Button type="button" ref={continuar} onClick={onContinuar}>Continuar editando</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
