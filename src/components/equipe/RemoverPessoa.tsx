import { useEffect, useState } from "react";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Pessoa } from "@/hooks/queries/useEquipe";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

type Resultado = { contatos?: number; negocios?: number; empresas?: number; tarefas?: number; conta_apagada?: boolean };

/**
 * Remove de verdade: transfere o trabalho, corta o acesso e desliga o vínculo, tudo numa
 * função do banco (`remove_org_member`). Pelo cliente é impossível: a policy de `profiles`
 * só deixa cada um mexer na própria linha.
 */
export function RemoverPessoa({ pessoa, pessoas, euId, onFechar, onRemovida }: {
  pessoa: Pessoa | null;
  pessoas: Pessoa[];
  euId?: string;
  onFechar: () => void;
  onRemovida: () => void;
}) {
  const { toast } = useToast();
  const [herdeiro, setHerdeiro] = useState("");
  // Apagar a conta é irreversível, então fica à vista. Ligado por padrão porque, sem isso,
  // convidar o mesmo e-mail de novo falha com "já registrado".
  const [apagarConta, setApagarConta] = useState(true);
  const [removendo, setRemovendo] = useState(false);

  useEffect(() => { if (pessoa) { setHerdeiro(euId ?? ""); setApagarConta(true); } }, [pessoa, euId]);

  const remover = async () => {
    if (!pessoa) return;
    setRemovendo(true);
    try {
      // `.call`: destacar `supabase.rpc` numa variável perde o `this` e estoura antes do await.
      const rpc = supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ data: Resultado | null; error: unknown }>;
      const { data, error } = await rpc.call(supabase, "remove_org_member", { _user_id: pessoa.id, _transfer_to: herdeiro || null, _apagar_conta: apagarConta });
      if (error) throw error;
      const n = (data?.contatos ?? 0) + (data?.negocios ?? 0) + (data?.empresas ?? 0) + (data?.tarefas ?? 0);
      const destino = pessoas.find((p) => p.id === herdeiro)?.nome ?? "você";
      toast({
        title: data?.conta_apagada ? `${pessoa.nome} saiu e a conta foi excluída` : `${pessoa.nome} saiu da equipe`,
        description: n === 0 ? "Não havia registros para transferir." : `${n} ${pluralizar(n, "registro passou", "registros passaram")} para ${destino}.`,
      });
      onFechar();
      onRemovida();
    } catch (e: unknown) {
      toast({ title: "Não foi possível remover", description: mensagemErro(e), variant: "destructive" });
    } finally {
      setRemovendo(false);
    }
  };

  return (
    <Dialog open={!!pessoa} onOpenChange={(aberto) => { if (!aberto && !removendo) onFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Remover {pessoa?.nome}?</DialogTitle>
          <DialogDescription>Perde o acesso na hora. Os contatos, negócios, empresas e tarefas passam para quem você escolher.</DialogDescription>
        </DialogHeader>
        <Campo rotulo="Passar o trabalho para" ajuda="A caixa de e-mail não é transferida.">
          {(p) => (
            <Select value={herdeiro} onValueChange={setHerdeiro}>
              <SelectTrigger {...p}><SelectValue placeholder="Selecione" /></SelectTrigger>
              <SelectContent>
                {pessoas.filter((x) => x.id !== pessoa?.id).map((x) => <SelectItem key={x.id} value={x.id}>{x.nome}{x.id === euId && " (você)"}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </Campo>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox checked={apagarConta} onCheckedChange={(v) => setApagarConta(v === true)} className="mt-0.5" />
          <span>
            Excluir a conta também
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {apagarConta ? "Não dá para desfazer. O e-mail fica livre para um novo convite." : "A conta continua existindo, e um novo convite para este e-mail não funciona."}
            </span>
          </span>
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar} disabled={removendo}>Cancelar</Button>
          <Button variant="destructive" onClick={() => void remover()} disabled={removendo}>{removendo ? "Removendo…" : "Remover"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
