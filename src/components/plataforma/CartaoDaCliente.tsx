import { CartaoDeRegistro } from "@/components/padrao";
import { nomeDaEmpresa, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";
import { FaixaDaCliente, MarcaDaCliente } from "./MarcaDaCliente";
import { SituacaoDaEmpresa } from "./SituacaoDaEmpresa";
import { ResumoDoCadastro } from "./VisaoGeral";

/** A empresa cliente como ela é: as cores, a logo, o ramo, e quanto usa o CRM. */
export function CartaoDaCliente({ empresa: e, aberta, aoAbrir }: { empresa: EmpresaCliente; aberta: boolean; aoAbrir: () => void }) {
  const usos = [
    e.contatos > 0 && `${formatarNumero(e.contatos)} ${pluralizar(e.contatos, "contato")}`,
    e.mensagens > 0 && `${formatarNumero(e.mensagens)} ${pluralizar(e.mensagens, "mensagem", "mensagens")}`,
  ].filter(Boolean).join(", ");
  return (
    <CartaoDeRegistro onClick={aoAbrir} aria-current={aberta || undefined} className={cn("gap-0 overflow-hidden p-0", aberta && "vx-linha-aberta ring-2 ring-primary")}>
      <FaixaDaCliente empresa={e} className="h-16 w-full" />
      <span className="flex w-full min-w-0 flex-1 flex-col px-4 pb-4">
        <span className="-mt-6 flex items-end justify-between gap-3">
          <MarcaDaCliente empresa={e} />
          <SituacaoDaEmpresa empresa={e} />
        </span>
        <span className="mt-3 block w-full truncate text-base font-semibold">{nomeDaEmpresa(e)}</span>
        <ResumoDoCadastro empresa={e} />
        <span className="mt-4 block text-xs text-muted-foreground">
          {e.ultimo_acesso ? `Entrou ${formatarTempoRelativo(e.ultimo_acesso)}` : "Nunca entrou"}
          <span className="block min-h-4 truncate">{usos}</span>
        </span>
      </span>
    </CartaoDeRegistro>
  );
}
