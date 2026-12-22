import { useState } from "react";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

/**
 * Consentimento (LGPD), nas duas direções. Sair da lista exige motivo: é o que explica,
 * depois, por que a pessoa parou de receber. Voltar não é desfazer, é registrar um
 * consentimento novo, e por isso também pede confirmação.
 */
export function ConsentimentoDoContato({ acao, nome, onSair, onVoltar, onFechar }: {
  acao: "sair" | "voltar" | null;
  nome: string;
  /** Devolvem se gravou: numa falha o diálogo fica aberto com o motivo digitado. */
  onSair: (motivo: string) => Promise<boolean>;
  onVoltar: () => Promise<boolean>;
  onFechar: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const saindo = acao === "sair";

  const fechar = () => { setMotivo(""); onFechar(); };
  const confirmar = async () => {
    setSalvando(true);
    const ok = saindo ? await onSair(motivo.trim()) : await onVoltar();
    setSalvando(false);
    if (ok) fechar();
  };

  return (
    <Dialog open={acao !== null} onOpenChange={(o) => { if (!o && !salvando) fechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{saindo ? `Remover ${nome} da lista de contato?` : "Registrar novo consentimento?"}</DialogTitle>
          <DialogDescription>
            {saindo
              ? "As sequências de e-mail e as automações param agora. A ficha e o histórico continuam aqui."
              : `Confirme só se ${nome} autorizou de novo o contato por e-mail e automação. O motivo da saída anterior é apagado.`}
          </DialogDescription>
        </DialogHeader>
        {saindo && (
          <Campo rotulo="Motivo">
            <Textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: pediu por telefone para não receber mais e-mails" />
          </Campo>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={fechar} disabled={salvando}>Cancelar</Button>
          <Button variant={saindo ? "destructive" : "default"} onClick={confirmar} disabled={salvando || (saindo && !motivo.trim())}>
            {salvando ? "Registrando…" : saindo ? "Remover da lista" : "Registrar consentimento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
