import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLossReasons } from "@/hooks/queries/useLossReasons";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Por que o negócio foi perdido, antes de gravar.
 *
 * A categoria vem do catálogo `loss_reasons` e a observação vai separada: concatenadas,
 * cada observação virava um grupo novo no relatório de perdas (ver `dealsApi.updateStatus`).
 * Só motivos ativos, senão a organização reintroduziria em silêncio um que desativou.
 */
export function PerderNegocio({ quantos, onFechar, onConfirmar }: {
  /** Quantos negócios serão marcados. 0 = fechado. */
  quantos: number;
  onFechar: () => void;
  /** Rejeitar mantém o diálogo aberto, com o que a pessoa escreveu. */
  onConfirmar: (motivoId: string | null, observacao: string | null) => Promise<unknown>;
}) {
  const { isAdmin } = useAuth();
  const { data: motivos = [], isLoading, isError, refetch } = useLossReasons(true);
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const aberto = quantos > 0;
  useEffect(() => { if (aberto) { setMotivo(""); setObservacao(""); } }, [aberto]);

  const semCatalogo = !isLoading && !isError && motivos.length === 0;
  const confirmar = async () => {
    setSalvando(true);
    try { await onConfirmar(motivo || null, observacao.trim() || null); } catch { /* a tela já avisou */ } finally { setSalvando(false); }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && !salvando && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{quantos > 1 ? `Marcar ${quantos} negócios como perdidos` : "Marcar como perdido"}</DialogTitle>
          <DialogDescription>O motivo aparece no relatório de perdas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="motivo-da-perda">Motivo</Label>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Carregando motivos…</p>
            ) : isError ? (
              <p className="text-sm text-destructive">
                Não foi possível carregar os motivos.{" "}
                <button type="button" onClick={() => refetch()} className="font-semibold underline underline-offset-2">Tentar novamente</button>
              </p>
            ) : semCatalogo ? (
              // Sem motivo cadastrado o botão ficava travado, e ninguém conseguia perder negócio.
              <p className="text-sm text-muted-foreground">
                Nenhum motivo cadastrado.{" "}
                {isAdmin
                  ? <Link to="/settings?aba=pipelines" className="font-semibold text-primary hover:underline">Cadastrar motivos</Link>
                  : "Descreva abaixo o que aconteceu."}
              </p>
            ) : (
              <Select value={motivo} onValueChange={setMotivo}>
                <SelectTrigger id="motivo-da-perda"><SelectValue placeholder="Selecionar motivo" /></SelectTrigger>
                <SelectContent>
                  {motivos.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="observacao-da-perda">Observação (opcional)</Label>
            <Textarea id="observacao-da-perda" value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="O que pesou na decisão" rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
          <Button onClick={confirmar} disabled={salvando || isLoading || (!semCatalogo && !motivo)}>
            {salvando && <Loader2 className="animate-spin" />}Marcar como perdido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
