import { useState, type FormEvent } from "react";
import { CamposDaEmpresa, dadosDaEmpresa, paraGravar } from "@/components/crm/CamposDaEmpresa";
import { CamposExtras } from "@/components/crm/CamposExtras";
import { SeletorDeContato } from "@/components/crm/SeletorDeContato";
import { Loader2, X } from "@/components/icones";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useCamposPersonalizados } from "@/hooks/queries/useCamposPersonalizados";
import { useContactsPicker } from "@/hooks/queries/useContacts";
import { useCreateCompany } from "@/hooks/queries/useCompanies";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { obrigatorioFaltando, type ValoresExtras } from "@/lib/campos-extras";
import { nomeDoContato } from "@/lib/contato-formato";
import { gravar, mensagemErro } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

interface CompanyCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

export function CompanyCreateModal({ open, onOpenChange, onCreated }: CompanyCreateModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Só existe aberto: cada cadastro começa em branco. */}
        <NovaEmpresa onFechar={() => onOpenChange(false)} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  );
}

function NovaEmpresa({ onFechar, onCreated }: { onFechar: () => void; onCreated: () => void }) {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const { mutateAsync: criar } = useCreateCompany();
  const { data: contatos = [] } = useContactsPicker();
  /** Aqui, só os obrigatórios: os outros se completam na ficha. */
  const campos = useCamposPersonalizados("companies").filter((c) => c.is_required);
  const [dados, setDados] = useState(() => dadosDaEmpresa());
  const [extras, setExtras] = useState<ValoresExtras>({});
  const [ligados, setLigados] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !dados.name.trim() || salvando) return;
    const faltando = obrigatorioFaltando(campos, extras);
    if (faltando) { toast({ title: `Preencha “${faltando.field_label}”`, variant: "destructive" }); return; }
    setSalvando(true);
    let erroDoVinculo: unknown = null;
    const ok = await agir(async () => {
      const nova = await criar({
        org_id: orgId, owner_id: user?.id, ...paraGravar(dados), ...(campos.length > 0 ? { campos_extras: extras as Json } : {}),
      });
      // A empresa já existe: uma falha aqui é só do vínculo, e é isso que o aviso diz.
      if (ligados.length > 0) await gravar(supabase.from("contacts").update({ company_id: nova.id }).in("id", ligados)).catch((x: unknown) => { erroDoVinculo = x; });
    }, { erro: "Não foi possível criar a empresa" });
    setSalvando(false);
    if (!ok) return;
    if (erroDoVinculo) toast({ title: "Empresa criada, mas os contatos não foram ligados a ela", description: mensagemErro(erroDoVinculo), variant: "destructive" });
    else toast({ title: "Empresa criada", description: ligados.length > 0 ? `${ligados.length} ${pluralizar(ligados.length, "contato ligado", "contatos ligados")}.` : undefined });
    onFechar();
    onCreated();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Nova empresa</DialogTitle>
        <DialogDescription>{campos.length > 0 ? "Só o nome e os campos marcados são obrigatórios." : "Só o nome é obrigatório."}</DialogDescription>
      </DialogHeader>
      <form onSubmit={salvar} className="space-y-3">
        <CamposDaEmpresa dados={dados} mudar={(p) => setDados((d) => ({ ...d, ...p }))} />
        <CamposExtras campos={campos} valores={extras} onChange={(k, v) => setExtras((x) => ({ ...x, [k]: v }))} />
        <Campo rotulo="Contatos desta empresa">
          {(p) => (
            <SeletorDeContato id={p.id} contatos={contatos.filter((c) => !ligados.includes(c.id))} valor="" placeholder="Adicionar contato"
              aoMudar={(id) => setLigados((l) => [...l, id])} />
          )}
        </Campo>
        {ligados.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {contatos.filter((c) => ligados.includes(c.id)).map((c) => {
              const nome = nomeDoContato(c.first_name, c.last_name);
              return (
                <li key={c.id} className="flex h-8 items-center rounded-md border border-border pl-2.5 text-sm">
                  {nome}
                  <button type="button" aria-label={`Tirar ${nome}`} onClick={() => setLigados((l) => l.filter((x) => x !== c.id))}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground">
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onFechar} disabled={salvando}>Cancelar</Button>
          <Button type="submit" disabled={!dados.name.trim() || salvando}>{salvando && <Loader2 aria-hidden="true" className="animate-spin" />}Criar empresa</Button>
        </DialogFooter>
      </form>
    </>
  );
}
