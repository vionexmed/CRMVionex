import type { FormEvent, ReactNode } from "react";
import { LogoUploadField } from "@/components/crm/LogoUploadField";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useMarca } from "@/hooks/useMarca";
import { montarAssinaturaHtml, temAssinatura, type DadosAssinatura } from "@/lib/email-signature";

const CAMPOS: { chave: keyof DadosAssinatura; rotulo: string; exemplo: string }[] = [
  { chave: "nome", rotulo: "Nome", exemplo: "Ana Prado" },
  { chave: "cargo", rotulo: "Cargo", exemplo: "Consultoria comercial" },
  { chave: "empresa", rotulo: "Empresa", exemplo: "Sua Empresa" },
  { chave: "telefone", rotulo: "Telefone", exemplo: "+55 11 99999-9999" },
  { chave: "email", rotulo: "E-mail", exemplo: "ana@empresa.com.br" },
  { chave: "site", rotulo: "Site", exemplo: "www.empresa.com.br" },
];

/**
 * O formulário das duas assinaturas, a da pessoa e a da empresa.
 *
 * A PRÉVIA não é aproximação: `montarAssinaturaHtml` produz a mesma string que o envio usa.
 * A tela da empresa tinha um desenho próprio, e o e-mail saía diferente do que ela mostrava.
 */
export function FormularioDeAssinatura({ dados, onChange, onSalvar, salvando, imagem, vazia, antes }: {
  dados: DadosAssinatura;
  onChange: (dados: DadosAssinatura) => void;
  onSalvar: () => void;
  salvando: boolean;
  /** "foto" da pessoa, "logo" da empresa. */
  imagem: "foto" | "logo";
  /** O que a prévia diz sem nada preenchido. */
  vazia: string;
  /** Campos que só uma das telas tem. */
  antes?: ReactNode;
}) {
  const { marca } = useMarca();
  const html = montarAssinaturaHtml(dados, marca.cor);
  const enviar = (e: FormEvent) => { e.preventDefault(); if (!salvando) onSalvar(); };
  return (
    <form onSubmit={enviar} className="space-y-5">
      <section aria-label="Prévia" className="space-y-1.5">
        <p className="text-sm font-semibold">Prévia</p>
        {/* Branco nos dois temas: é o papel do e-mail de quem recebe. */}
        <div className="min-h-24 overflow-x-auto rounded-md border border-border bg-white p-5">
          {/* O HTML vem de montarAssinaturaHtml, que escapa toda entrada de quem usa. */}
          {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : <p className="text-sm text-neutral-600">{vazia}</p>}
        </div>
      </section>
      <LogoUploadField value={dados.fotoUrl ?? ""} onChange={(fotoUrl) => onChange({ ...dados, fotoUrl })} rotulo={imagem} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {antes}
        {CAMPOS.map((c) => (
          <Campo key={c.chave} rotulo={c.rotulo}>
            <Input placeholder={c.exemplo} value={dados[c.chave] ?? ""} onChange={(e) => onChange({ ...dados, [c.chave]: e.target.value })} />
          </Campo>
        ))}
        <Campo rotulo="Texto adicional" className="sm:col-span-2">
          <Textarea className="min-h-16" placeholder="Endereço, aviso de confidencialidade…" value={dados.extra ?? ""} onChange={(e) => onChange({ ...dados, extra: e.target.value })} />
        </Campo>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => onChange({})} disabled={salvando || !temAssinatura(dados)}>Limpar</Button>
        <Button type="submit" disabled={salvando}>Salvar</Button>
      </div>
    </form>
  );
}
