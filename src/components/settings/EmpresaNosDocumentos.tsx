import { useEffect, useState, type FormEvent } from "react";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useEmpresaDoDocumento } from "@/hooks/queries/useEmpresaDoDocumento";
import { useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { cnpjValido, formatarCnpj } from "@/lib/cnpj";
import { CAMPOS_DA_EMPRESA, empresaVazia, type DadosDaEmpresa } from "@/lib/empresa-documento";

const CAMPOS: { chave: keyof DadosDaEmpresa; rotulo: string; placeholder: string; largo?: boolean }[] = [
  { chave: "razao_social", rotulo: "Razão social", placeholder: "Vionex Serviços Ltda." },
  { chave: "cnpj", rotulo: "CNPJ", placeholder: "00.000.000/0000-00" },
  { chave: "endereco", rotulo: "Endereço", placeholder: "Rua, número, bairro, cidade/UF, CEP", largo: true },
  { chave: "telefone", rotulo: "Telefone", placeholder: "(11) 0000-0000" },
  { chave: "email", rotulo: "E-mail", placeholder: "contato@empresa.com.br" },
  { chave: "site", rotulo: "Site", placeholder: "www.empresa.com.br" },
];

/**
 * Os dados que aparecem como EMITENTE nos orçamentos. Campo vazio não aparece
 * no documento; CNPJ preenchido precisa fechar nos dígitos verificadores, para
 * não imprimir um número inventado num papel que o cliente vai guardar.
 */
export function EmpresaNosDocumentos({ soLeitura = false }: { soLeitura?: boolean }) {
  const agir = useAcao();
  const { data, isError } = useEmpresaDoDocumento();
  const salvar = useSalvarOrganizacao();
  const [form, setForm] = useState<DadosDaEmpresa>(empresaVazia());

  useEffect(() => { if (data) setForm(data.empresa); }, [data]);

  const cnpjInvalido = form.cnpj.trim() !== "" && !cnpjValido(form.cnpj);

  const gravar = (e: FormEvent) => {
    e.preventDefault();
    if (cnpjInvalido) return;
    const limpa = Object.fromEntries(CAMPOS_DA_EMPRESA.map((k) => [k, k === "cnpj" && form.cnpj ? formatarCnpj(form.cnpj) : form[k].trim()]));
    void agir(() => salvar.mutateAsync({ settings: { empresa: limpa } }), { ok: "Dados dos orçamentos atualizados", erro: "Não foi possível salvar" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nos orçamentos</CardTitle>
        <CardDescription>Aparecem como emitente no documento. Campo vazio não aparece.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={gravar}>
          {/* Sem a leitura, salvar gravaria os campos vazios por cima do que existe. */}
          <fieldset disabled={soLeitura || !data} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {CAMPOS.map((c) => (
              <Campo key={c.chave} rotulo={c.rotulo} className={c.largo ? "sm:col-span-2" : undefined} erro={c.chave === "cnpj" && cnpjInvalido ? "CNPJ inválido: confira os dígitos." : null}>
                <Input
                  value={form[c.chave]}
                  placeholder={c.placeholder}
                  inputMode={c.chave === "cnpj" ? "numeric" : c.chave === "telefone" ? "tel" : undefined}
                  onChange={(e) => setForm({ ...form, [c.chave]: c.chave === "cnpj" ? formatarCnpj(e.target.value) : e.target.value })}
                />
              </Campo>
            ))}
            <div className="flex items-center justify-end gap-3 sm:col-span-2">
              {isError && <p role="alert" className="text-sm text-destructive">Não foi possível carregar estes dados. Recarregue a página.</p>}
              <Button type="submit" disabled={cnpjInvalido || salvar.isPending}>Salvar</Button>
            </div>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
