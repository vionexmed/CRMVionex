import { useState, type FormEvent } from "react";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { MOEDAS } from "@/lib/formato";

export function PassoDaEmpresa({ nome: nomeSalvo, moeda: moedaSalva, onSeguir }: { nome: string; moeda: string; onSeguir: () => void }) {
  const agir = useAcao();
  const salvar = useSalvarOrganizacao();
  const [nome, setNome] = useState(nomeSalvo);
  const [moeda, setMoeda] = useState(moedaSalva);

  const seguir = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || salvar.isPending) return;
    if (await agir(() => salvar.mutateAsync({ nome: nome.trim(), settings: { currency: moeda } }), { erro: "Não foi possível salvar a empresa" })) onSeguir();
  };

  return (
    <form onSubmit={(e) => void seguir(e)} className="space-y-4">
      <Campo rotulo="Nome da empresa">
        <Input autoComplete="organization" value={nome} onChange={(e) => setNome(e.target.value)} />
      </Campo>
      <Campo rotulo="Moeda dos negócios">
        {(p) => (
          <Select value={moeda} onValueChange={setMoeda}>
            <SelectTrigger {...p}><SelectValue /></SelectTrigger>
            <SelectContent>
              {MOEDAS.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </Campo>
      <DialogFooter><Button type="submit" disabled={!nome.trim() || salvar.isPending}>{salvar.isPending ? "Salvando…" : "Continuar"}</Button></DialogFooter>
    </form>
  );
}
