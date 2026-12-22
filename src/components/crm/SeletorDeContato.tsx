import { useMemo } from "react";
import { SeletorComBusca } from "@/components/padrao/SeletorComBusca";
import { nomeDoContato } from "@/lib/contato-formato";

/** O mínimo que o seletor precisa. Serve tanto para o tipo do banco quanto para
 *  o resumo que `listForPicker` devolve. */
export type ContatoSelecionavel = {
  id: string;
  first_name: string;
  last_name?: string | null;
  email?: string | null;
};

/**
 * Escolher uma pessoa. A busca casa com nome e e-mail: num CRM o e-mail é o que
 * distingue dois homônimos.
 *
 * O nome vem de `contato-formato.ts`, e não de uma concatenação daqui: aquele módulo
 * normaliza a caixa ("CLAUDIA MOSCHEN" → "Claudia Moschen") e devolve "Sem nome" quando
 * não há nome.
 */
export function SeletorDeContato({
  id, contatos, valor, aoMudar, permitirNenhum = false, rotuloNenhum = "Nenhum", placeholder = "Selecionar contato",
  sufixoDe, disabled, className,
}: {
  id?: string;
  contatos: ContatoSelecionavel[];
  valor: string;
  aoMudar: (valor: string) => void;
  /** Mostra a opção "Nenhum" no topo. O valor dela é `"none"`. */
  permitirNenhum?: boolean;
  rotuloNenhum?: string;
  placeholder?: string;
  /** Texto extra à direita de cada nome: pontuação, e-mail, o que servir. */
  sufixoDe?: (c: ContatoSelecionavel) => string | null;
  disabled?: boolean;
  className?: string;
}) {
  const opcoes = useMemo(
    () => contatos.map((c) => ({
      valor: c.id,
      rotulo: nomeDoContato(c.first_name, c.last_name),
      busca: c.email,
      detalhe: sufixoDe?.(c) ?? null,
    })),
    [contatos, sufixoDe],
  );
  return (
    <SeletorComBusca
      id={id} opcoes={opcoes} valor={valor} aoMudar={aoMudar} permitirNenhum={permitirNenhum} rotuloNenhum={rotuloNenhum}
      placeholder={placeholder} textoDaBusca="Buscar por nome ou e-mail" textoVazio="Nenhum contato encontrado."
      disabled={disabled} className={className}
    />
  );
}
