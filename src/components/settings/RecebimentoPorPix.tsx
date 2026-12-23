import { useEffect, useState, type FormEvent } from "react";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useOrganizacao, useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { formatarDocumento, normalizarChave, type TipoDeChave } from "../../../supabase/functions/_shared/orcamento/pix";

const TIPOS: { valor: TipoDeChave; rotulo: string; exemplo: string }[] = [
  { valor: "cpf_cnpj", rotulo: "CPF ou CNPJ", exemplo: "00.000.000/0000-00" },
  { valor: "email", rotulo: "E-mail", exemplo: "financeiro@empresa.com.br" },
  { valor: "telefone", rotulo: "Telefone", exemplo: "(11) 90000-0000" },
  { valor: "aleatoria", rotulo: "Chave aleatória", exemplo: "00000000-0000-0000-0000-000000000000" },
];

/** A chave que vira o QR code do orçamento aprovado. O dinheiro cai direto na conta da empresa. */
export function RecebimentoPorPix({ soLeitura = false }: { soLeitura?: boolean }) {
  const agir = useAcao();
  const { data } = useOrganizacao();
  const salvar = useSalvarOrganizacao();
  const [form, setForm] = useState({ tipo: "cpf_cnpj" as TipoDeChave, chave: "", nome: "" });
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    const r = data?.settings.recebimento as { tipo?: TipoDeChave; chave?: string; nome?: string } | undefined;
    if (r) setForm({ tipo: TIPOS.some((t) => t.valor === r.tipo) ? r.tipo! : "cpf_cnpj", chave: r.tipo === "cpf_cnpj" ? formatarDocumento(r.chave ?? "") : r.chave ?? "", nome: r.nome ?? "" });
  }, [data]);

  const vazio = !form.chave.trim() && !form.nome.trim();
  const chave = normalizarChave(form.tipo, form.chave);
  const erros = { chave: vazio || chave ? null : "Confira a chave: ela não combina com o tipo escolhido.", nome: vazio || form.nome.trim() ? null : "O nome que aparece no banco." };

  const gravar = (e: FormEvent) => {
    e.preventDefault();
    if (erros.chave || erros.nome) { setTentou(true); return; }
    setTentou(false);
    void agir(() => salvar.mutateAsync({ settings: { recebimento: vazio ? null : { tipo: form.tipo, chave: chave!, nome: form.nome.trim() } } }),
      { ok: vazio ? "Chave Pix removida" : "Chave Pix salva", erro: "Não foi possível salvar a chave" });
  };

  return (
    <Card id="pix">
      <CardHeader>
        <CardTitle>Receber por Pix</CardTitle>
        <CardDescription>O cliente aprova o orçamento e já paga pelo QR code. O dinheiro cai direto na sua conta.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={gravar} noValidate>
          <fieldset disabled={soLeitura || !data} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Campo rotulo="Tipo da chave">
              {(p) => (
                <Select value={form.tipo} onValueChange={(tipo) => setForm({ ...form, tipo: tipo as TipoDeChave })} disabled={soLeitura}>
                  <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                  <SelectContent>{TIPOS.map((t) => <SelectItem key={t.valor} value={t.valor}>{t.rotulo}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </Campo>
            <Campo rotulo="Chave" erro={tentou ? erros.chave : null}>
              <Input value={form.chave} placeholder={TIPOS.find((t) => t.valor === form.tipo)!.exemplo} autoComplete="off"
                onChange={(e) => setForm({ ...form, chave: form.tipo === "cpf_cnpj" ? formatarDocumento(e.target.value) : e.target.value })} />
            </Campo>
            <Campo rotulo="Nome de quem recebe" ajuda="Como está no banco. O cliente confere antes de pagar." erro={tentou ? erros.nome : null} className="sm:col-span-2">
              <Input value={form.nome} maxLength={60} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </Campo>
            <div className="flex justify-end sm:col-span-2"><Button type="submit" disabled={salvar.isPending}>Salvar</Button></div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
