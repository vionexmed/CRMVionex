import { useState } from "react";
import { NavegarNasFichas } from "@/components/crm/Ficha";
import { JanelaDaFicha } from "@/components/crm/JanelaDaFicha";
import type { Vizinhas } from "@/components/crm/vizinhas";
import { Mail, MessageCircle } from "@/components/icones";
import { AbasSegmentadas, BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { SheetTitle } from "@/components/ui/sheet";
import { useMudarEmpresa } from "@/hooks/queries/usePlataforma";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, type Fechamento } from "@/hooks/useRascunho";
import { nomeDaEmpresa, plataformaApi, type EmpresaCliente } from "@/lib/api/plataforma";
import { AbaDoAcesso } from "./AbaDoAcesso";
import { AbaDoCadastro } from "./AbaDoCadastro";
import { AbaDoUso } from "./AbaDoUso";
import { linksDeContato } from "./clientes";
import { FaixaDaCliente, MarcaDaCliente } from "./MarcaDaCliente";
import { SituacaoDaEmpresa } from "./SituacaoDaEmpresa";

const ABAS = [{ valor: "cadastro", rotulo: "Cadastro" }, { valor: "uso", rotulo: "Uso" }, { valor: "acesso", rotulo: "Acesso" }];
const DA_ABA = { cadastro: AbaDoCadastro, uso: AbaDoUso, acesso: AbaDoAcesso };

export function FichaDaEmpresaCliente({ empresa, aoFechar, vizinhas }: { empresa: EmpresaCliente | null; aoFechar: () => void; vizinhas: Vizinhas | undefined }) {
  const fechamento = useFechamento(aoFechar);
  const mostrada = useEnquantoAberto(!!empresa, empresa);
  // Mora aqui, e não na ficha: ao passar para a próxima empresa, a aba continua a mesma.
  const [aba, setAba] = useState("cadastro");
  return (
    <JanelaDaFicha aberta={!!empresa} registro={empresa?.id} onFechar={aoFechar} fechamento={fechamento} className="p-0 sm:p-0 [&>.vx-overlay-close]:bg-transparent">
      {vizinhas && <NavegarNasFichas vizinhas={vizinhas} fechamento={fechamento as Fechamento} />}
      {mostrada && <Ficha key={mostrada.id} empresa={mostrada} aba={aba as keyof typeof DA_ABA} aoTrocarDeAba={setAba} />}
    </JanelaDaFicha>
  );
}

function Ficha({ empresa: e, aba, aoTrocarDeAba }: { empresa: EmpresaCliente; aba: keyof typeof DA_ABA; aoTrocarDeAba: (aba: string) => void }) {
  const Conteudo = DA_ABA[aba], { whatsapp, email } = linksDeContato(e);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0">
        <FaixaDaCliente empresa={e} className="h-20 rounded-t-[inherit]" />
        <div className="px-6">
          <div className="relative -mt-8 flex"><MarcaDaCliente empresa={e} tamanho="lg" /></div>
          <SheetTitle className="mt-3 break-words text-2xl">{nomeDaEmpresa(e)}</SheetTitle>
          <div className="mt-1 flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <SituacaoDaEmpresa empresa={e} />
            <div className="flex gap-2">
              {whatsapp && <Button asChild variant="outline" size="sm"><a href={whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true" />WhatsApp</a></Button>}
              {email && <Button asChild variant="outline" size="sm"><a href={email}><Mail aria-hidden="true" />E-mail</a></Button>}
            </div>
          </div>
        </div>
        <AbasSegmentadas abas={ABAS} valor={aba} onChange={aoTrocarDeAba} rotulo="Partes da ficha" className="mt-3 border-b border-border px-6" />
      </header>
      <div role="tabpanel" aria-label={ABAS.find((a) => a.valor === aba)!.rotulo} className="min-h-0 flex-1 space-y-7 overflow-y-auto p-6">
        {e.bloqueada && <Bloqueada empresa={e} />}
        <Conteudo empresa={e} />
      </div>
    </div>
  );
}

function Bloqueada({ empresa: e }: { empresa: EmpresaCliente }) {
  const { mutateAsync: mudar, isPending } = useMudarEmpresa();
  const agir = useAcao();
  const liberar = () => agir(
    () => mudar({ id: e.id, fica: { bloqueada: false, recado: null }, gravar: () => plataformaApi.bloquear(e.id, false) }),
    { ok: "Empresa liberada", detalhe: `${nomeDaEmpresa(e)} já pode entrar.`, erro: "Não deu para liberar" },
  );
  return (
    <BarraDeMensagem tom="perigo" acao={<Button size="sm" className="mr-1" disabled={isPending} onClick={() => void liberar()}>Liberar</Button>}>
      Ninguém desta empresa consegue entrar.{e.recado && ` Recado na tela: “${e.recado}”`}
    </BarraDeMensagem>
  );
}
