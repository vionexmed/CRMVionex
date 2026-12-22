import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FormInput, Plus, Trash2 } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { VisoesDaLista } from "@/components/layout/ListaV1";
import { BotaoDeIcone, Campo, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { TagsDaEmpresa } from "@/components/settings/TagsDaEmpresa";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useCamposDeSaude } from "@/hooks/useCamposDeSaude";
import { supabase } from "@/integrations/supabase/client";
import { camposKey, useDefinicoesDeCampos } from "@/hooks/queries/useCamposPersonalizados";
import { codigoDoCampo, codigoReservado, type EntidadeComCampos } from "@/lib/campos-extras";
import { gravar } from "@/lib/erro-supabase";

const ENTIDADES: { valor: EntidadeComCampos; rotulo: string }[] = [
  { valor: "contacts", rotulo: "Contatos" }, { valor: "companies", rotulo: "Empresas" }, { valor: "deals", rotulo: "Negócios" },
];
const TIPOS: Record<string, string> = {
  text: "Texto", textarea: "Texto longo", number: "Número", currency: "Moeda", date: "Data", select: "Lista",
  multi_select: "Lista com várias escolhas", checkbox: "Sim ou não", url: "Link", email: "E-mail", phone: "Telefone",
};
const VAZIO = { rotulo: "", tipo: "text", opcoes: "", obrigatorio: false };

export function CustomFieldsTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const { data: campos = [], isPending, isError, refetch } = useDefinicoesDeCampos();
  const [entidade, setEntidade] = useState<EntidadeComCampos>("contacts");
  const [criando, setCriando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(VAZIO);
  const [excluindo, setExcluindo] = useState<{ id: string; field_label: string } | null>(null);
  const { role } = useAuth();
  const saude = useCamposDeSaude();
  const salvar = useSalvarOrganizacao();
  const reler = () => cache.invalidateQueries({ queryKey: camposKey(orgId) });

  const daEntidade = campos.filter((c) => c.entity_type === entidade);
  const nomeDaEntidade = ENTIDADES.find((e) => e.valor === entidade)!.rotulo.toLowerCase();
  const codigo = codigoDoCampo(form.rotulo);
  const repetido = codigo !== "" && daEntidade.some((c) => c.field_key === codigo);
  const reservado = codigoReservado(entidade, codigo);
  const ehLista = form.tipo === "select" || form.tipo === "multi_select";
  const opcoes = form.opcoes.split(",").map((o) => o.trim()).filter(Boolean);
  const pronto = codigo !== "" && !repetido && !reservado && (!ehLista || opcoes.length > 0);

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !pronto || salvando) return;
    setSalvando(true);
    const ok = await agir(() => gravar(supabase.from("custom_field_definitions").insert({
      org_id: orgId, entity_type: entidade, field_key: codigo, field_label: form.rotulo.trim(), field_type: form.tipo,
      is_required: form.obrigatorio, options: ehLista ? opcoes : [],
      field_order: daEntidade.length,
    })), { ok: "Campo criado", erro: "Não foi possível criar o campo" });
    setSalvando(false);
    // Recusado: o diálogo fica aberto com o que foi preenchido.
    if (!ok) return;
    setCriando(false);
    setForm(VAZIO);
    void reler();
  };

  const excluir = async () => {
    if (!excluindo) return;
    await agir(() => gravar(supabase.from("custom_field_definitions").delete().eq("id", excluindo.id)),
      { ok: "Campo excluído", erro: "Não foi possível excluir o campo" });
    setExcluindo(null);
    void reler();
  };

  if (isError) return <ErrorState titulo="Não foi possível carregar os campos" onTentarNovamente={() => void refetch()} />;
  if (isPending) return <LoadingState linhas={5} />;

  return (
    <>
      <VisoesDaLista<EntidadeComCampos> rotulo="Campos de" valor={entidade} onChange={setEntidade}
        visoes={ENTIDADES.map((e) => ({ ...e, contagem: campos.filter((c) => c.entity_type === e.valor).length }))}
        extra={<Button size="sm" variant="outline" onClick={() => setCriando(true)}><Plus aria-hidden="true" />Novo campo</Button>} />

      {daEntidade.length === 0 ? <EmptyState icone={FormInput} titulo={`Nenhum campo extra em ${nomeDaEntidade}`} descricao="Crie um para guardar algo que a ficha ainda não tem." /> : (
        <div className="vx-table">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Campo</TableHead><TableHead>Tipo</TableHead>
                <TableHead className="w-12"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {daEntidade.map((c) => (
                <TableRow key={c.id}>
                  <TableCell><span className="font-semibold">{c.field_label}</span>{c.is_required && <span className="text-muted-foreground"> · obrigatório</span>}</TableCell>
                  <TableCell>{TIPOS[c.field_type] ?? c.field_type}</TableCell>
                  <TableCell><BotaoDeIcone aria-label={`Excluir o campo ${c.field_label}`} icone={<Trash2 aria-hidden="true" />} onClick={() => setExcluindo(c)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {entidade === "contacts" && (
        <label className="flex items-center justify-between gap-4 text-sm">
          <span>
            <span className="block font-semibold">Campos da área de saúde</span>
            <span className="block text-xs text-muted-foreground">Pacientes por mês, equipamento atual e potencial de compra e aluguel na ficha do contato.</span>
          </span>
          <Switch checked={saude} disabled={role !== "owner" || salvar.isPending} aria-label="Campos da área de saúde"
            onCheckedChange={(v) => void agir(() => salvar.mutateAsync({ settings: { campos_de_saude: v } }), { erro: "Não foi possível salvar" })} />
        </label>
      )}

      {entidade === "contacts" && <TagsDaEmpresa />}

      <Dialog open={criando} onOpenChange={setCriando}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo campo</DialogTitle>
            <DialogDescription>Aparece na ficha de {nomeDaEntidade}.</DialogDescription>
          </DialogHeader>
          <form onSubmit={criar} className="space-y-4">
            <Campo rotulo="Nome" erro={repetido ? "Já existe um campo com esse nome." : reservado ? "A ficha do contato já tem esse campo." : null}>
              <Input value={form.rotulo} onChange={(e) => setForm({ ...form, rotulo: e.target.value })} placeholder="Ex.: Data de renovação" />
            </Campo>
            <Campo rotulo="Tipo">
              {(p) => (
                <Select value={form.tipo} onValueChange={(tipo) => setForm({ ...form, tipo })}>
                  <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(TIPOS).map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </Campo>
            {ehLista && (
              <Campo rotulo="Opções" ajuda="Separe com vírgula.">
                <Input value={form.opcoes} onChange={(e) => setForm({ ...form, opcoes: e.target.value })} placeholder="Pequeno, Médio, Grande" />
              </Campo>
            )}
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={form.obrigatorio} onCheckedChange={(v) => setForm({ ...form, obrigatorio: v === true })} />Preenchimento obrigatório</label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCriando(false)}>Cancelar</Button>
              <Button type="submit" disabled={!pronto || salvando}>Criar campo</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir o campo “${excluindo?.field_label ?? ""}”?`} onConfirmar={excluir} onFechar={() => setExcluindo(null)}>
        Ele some das fichas. Não dá para desfazer.
      </ConfirmarExclusao>
    </>
  );
}
