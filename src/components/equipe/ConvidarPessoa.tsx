import { useState, type FormEvent } from "react";
import { PAPEIS } from "@/components/equipe/papeis-e-permissoes";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { chamarFuncao } from "@/lib/api/funcoes";
import { mensagemErro } from "@/lib/erro-supabase";

export function ConvidarPessoa({ orgId, aberto, onFechar, onConvidada }: { orgId: string; aberto: boolean; onFechar: () => void; onConvidada: () => void }) {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [papel, setPapel] = useState("member");
  const [enviando, setEnviando] = useState(false);

  const convidar = async (e: FormEvent) => {
    e.preventDefault();
    const destino = email.trim();
    if (!destino || enviando) return;
    setEnviando(true);
    try {
      const data = await chamarFuncao<{ resent?: boolean } | null>("invite-member", { email: destino, role: papel, org_id: orgId });
      const jaTinhaConta = data?.resent;
      toast({
        title: "Convite enviado",
        description: jaTinhaConta ? `${destino} já tinha conta. O link leva para a sua empresa.` : `${destino} recebe um link para entrar.`,
      });
      setEmail("");
      setPapel("member");
      onFechar();
      onConvidada();
    } catch (err: unknown) {
      toast({ title: "Não deu para convidar", description: mensagemErro(err), variant: "destructive" });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => { if (!v) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Convidar pessoa</DialogTitle>
          <DialogDescription>Ela recebe um link por e-mail e cria a própria senha.</DialogDescription>
        </DialogHeader>
        <form onSubmit={convidar} className="space-y-4">
          <Campo rotulo="E-mail"><Input type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com.br" /></Campo>
          <Campo rotulo="Papel" ajuda={papel === "admin" ? "Também exclui, exporta e muda as configurações." : "Usa o CRM no dia a dia, sem mexer nas configurações."}>
            {(p) => (
              <Select value={papel} onValueChange={setPapel}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{PAPEIS.filter((x) => x.valor !== "owner").reverse().map((x) => <SelectItem key={x.valor} value={x.valor}>{x.rotulo}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Campo>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" disabled={!email.trim() || enviando}>{enviando ? "Enviando…" : "Enviar convite"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
