import { useState, type FormEvent } from "react";
import { BlocoDeDados, NavegarNasFichas } from "@/components/crm/Ficha";
import { JanelaDaFicha } from "@/components/crm/JanelaDaFicha";
import type { Vizinhas } from "@/components/crm/vizinhas";
import { Bot, FileText, Instagram, Mail, MessageCircle, Phone, ShieldOff, Webhook, type TipoIcone } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { BarraDeMensagem, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useEmpresaCliente, useMudarEmpresa } from "@/hooks/queries/usePlataforma";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, type Fechamento } from "@/hooks/useRascunho";
import type { Recurso } from "@/lib/api/acesso";
import { nomeDaEmpresa, plataformaApi, type DetalheDaEmpresa, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarTelefone } from "@/lib/contato-formato";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarData, formatarDataHora, formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";
import { nomeDaOrigem } from "@/lib/origem";
import { SO_EU, type PerfilDaEmpresa } from "@/lib/perfil-da-empresa";
import { SituacaoDaEmpresa } from "./SituacaoDaEmpresa";

const RECURSO: { id: Recurso; nome: string; icone: TipoIcone; uso?: [um: string, muitos?: string] }[] = [
  { id: "whatsapp", nome: "WhatsApp", icone: MessageCircle, uso: ["mensagem", "mensagens"] },
  { id: "instagram", nome: "Instagram", icone: Instagram, uso: ["mensagem", "mensagens"] },
  { id: "email", nome: "E-mail", icone: Mail, uso: ["e-mail"] },
  { id: "ligacao", nome: "Ligações", icone: Phone, uso: ["ligação", "ligações"] },
  { id: "orcamento", nome: "Orçamento por link", icone: FileText, uso: ["orçamento"] },
  { id: "api", nome: "API e avisos para outros sistemas", icone: Webhook },
];
const PAPEL: Record<string, string> = { owner: "Proprietário", admin: "Administrador", member: "Membro" };

export function FichaDaEmpresaCliente({ empresa, aoFechar, vizinhas }: { empresa: EmpresaCliente | null; aoFechar: () => void; vizinhas: Vizinhas | undefined }) {
  const fechamento = useFechamento(aoFechar);
  const mostrada = useEnquantoAberto(!!empresa, empresa);
  return (
    <JanelaDaFicha aberta={!!empresa} registro={empresa?.id} onFechar={aoFechar} fechamento={fechamento} className="p-0 sm:p-0">
      {vizinhas && <NavegarNasFichas vizinhas={vizinhas} fechamento={fechamento as Fechamento} />}
      {mostrada && <Ficha key={mostrada.id} empresa={mostrada} />}
    </JanelaDaFicha>
  );
}

function Ficha({ empresa: e }: { empresa: EmpresaCliente }) {
  const { data, isError, error, refetch } = useEmpresaCliente(e.id);
  const { mutateAsync: mudar, isPending } = useMudarEmpresa();
  const agir = useAcao();
  const [bloqueando, setBloqueando] = useState(false);
  const nome = nomeDaEmpresa(e);
  const alternar = (r: (typeof RECURSO)[number], ligado: boolean): void => void agir(
    () => mudar({ id: e.id, fica: { desligados: ligado ? e.desligados.filter((d) => d !== r.id) : [...e.desligados, r.id] }, gravar: () => plataformaApi.recurso(e.id, r.id, ligado) }),
    { erro: ligado ? "Não deu para ligar" : "Não deu para desligar" },
  );
  const desbloquear = () => agir(
    () => mudar({ id: e.id, fica: { bloqueada: false, recado: null }, gravar: () => plataformaApi.bloquear(e.id, false) }),
    { ok: "Empresa liberada", detalhe: `${nome} já pode entrar.`, erro: "Não deu para liberar" },
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-start gap-3 border-b border-border py-4 pl-6 pr-36">
        <Iniciais nome={nome} forma="empresa" tamanho="lg" />
        <div className="min-w-0">
          <SheetTitle className="break-words">{nome}</SheetTitle>
          <SituacaoDaEmpresa empresa={e} />
        </div>
      </header>

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto p-6">
        {e.bloqueada && (
          <BarraDeMensagem tom="perigo" acao={<Button size="sm" className="mr-1" disabled={isPending} onClick={() => void desbloquear()}>Liberar</Button>}>
            Ninguém desta empresa consegue entrar.{e.recado && ` Recado na tela: “${e.recado}”`}
          </BarraDeMensagem>
        )}

        <BlocoDeDados titulo="Dados" itens={[
          ["Proprietário", e.dono_nome],
          ["E-mail", e.dono_email && <a href={`mailto:${e.dono_email}`} className="text-primary hover:underline">{e.dono_email}</a>],
          ["Cliente desde", formatarData(e.criada_em)],
          ["Veio de", nomeDaOrigem(e.origem)],
          ["Campanha", e.origem?.utm_campaign],
          ["Anúncio", e.origem?.utm_content],
          ["Último acesso", e.ultimo_acesso ? formatarDataHora(e.ultimo_acesso) : "Nunca entrou"],
          ["Contatos", !!e.contatos && formatarNumero(e.contatos)],
          ["Negócios", !!e.negocios && formatarNumero(e.negocios)],
        ]} />

        {data && <Perfil perfil={data.perfil} />}

        <section>
          <h3 className="vx-titulo-secao">O que a empresa pode usar</h3>
          <ul className="mt-2 divide-y divide-border">
            {RECURSO.map((r) => {
              const ligado = !e.desligados.includes(r.id), usos = r.uso && r.id !== "api" ? data?.uso[r.id] ?? 0 : 0;
              const apoio = [e.conexoes.includes(r.id) && "Conectado", usos > 0 && `${formatarNumero(usos)} ${pluralizar(usos, r.uso![0], r.uso![1])} em 30 dias`].filter(Boolean).join(", ");
              return (
                <LinhaDeRecurso key={r.id} nome={r.nome} icone={r.icone} apoio={apoio}>
                  <Switch checked={ligado} onCheckedChange={(v) => alternar(r, v)} aria-label={r.nome} />
                </LinhaDeRecurso>
              );
            })}
            <IaDaEmpresa key={`${e.limite_sugestoes}:${e.limite_agente}`} empresa={e} />
          </ul>
        </section>

        {isError ? <ErrorState titulo="Não deu para carregar o resto" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
          : !data ? <LoadingState linhas={3} /> : <Detalhes detalhe={data} />}

        {!e.bloqueada && (
          <section className="border-t border-border pt-6">
            <h3 className="vx-titulo-secao">Bloquear a empresa</h3>
            <p className="mt-1 text-sm text-muted-foreground">Todos saem na hora, e nada mais é enviado por ela. Nenhum dado é apagado, e o que chegar de cliente continua sendo guardado.</p>
            <Button variant="outline" className="mt-3 text-destructive" onClick={() => setBloqueando(true)}><ShieldOff aria-hidden="true" />Bloquear</Button>
          </section>
        )}
      </div>
      {bloqueando && <Bloquear empresa={e} aoFechar={() => setBloqueando(false)} />}
    </div>
  );
}

function LinhaDeRecurso({ nome, icone: Icone, apoio, children }: { nome: string; icone: TipoIcone; apoio?: string; children: React.ReactNode }) {
  return (
    <li className="flex min-h-14 items-center gap-3 py-2">
      <Icone aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">{nome}</p>
        {apoio && <p className="text-xs text-muted-foreground">{apoio}</p>}
      </div>
      {children}
    </li>
  );
}

const inteiro = (s: string) => Math.min(1_000_000, Math.max(0, Math.trunc(Number(s) || 0)));

/** A IA custa por uso: além de ligar, tem o limite do mês. */
function IaDaEmpresa({ empresa: e }: { empresa: EmpresaCliente }) {
  const { mutateAsync: mudar, isPending } = useMudarEmpresa();
  const agir = useAcao();
  const [sugestoes, setSugestoes] = useState(String(e.limite_sugestoes));
  const [agente, setAgente] = useState(String(e.limite_agente));
  const mudou = inteiro(sugestoes) !== e.limite_sugestoes || inteiro(agente) !== e.limite_agente;
  const gravar = (ia: boolean, a: number, b: number) => () =>
    mudar({ id: e.id, fica: { ia, limite_sugestoes: a, limite_agente: b }, gravar: () => plataformaApi.ia(e.id, ia, a, b) });
  const salvar = (ev: FormEvent) => {
    ev.preventDefault();
    void agir(gravar(e.ia, inteiro(sugestoes), inteiro(agente)), { ok: "Limite salvo", erro: "Não deu para salvar o limite" });
  };
  return (
    <>
      <LinhaDeRecurso nome="IA" icone={Bot} apoio={e.ia ? undefined : "Agente, sugestões de resposta, resumos e respostas no fluxo"}>
        <Switch checked={e.ia} aria-label="IA" onCheckedChange={(v) => void agir(gravar(v, e.limite_sugestoes, e.limite_agente), { erro: v ? "Não deu para ligar" : "Não deu para desligar" })} />
      </LinhaDeRecurso>
      {e.ia && (
        <li className="py-3">
          <form onSubmit={salvar} className="grid grid-cols-2 gap-3">
            <Campo rotulo="Sugestões por mês" ajuda={`${formatarNumero(e.usou_sugestoes)} usadas neste mês`}>
              <Input inputMode="numeric" value={sugestoes} onChange={(ev) => setSugestoes(ev.target.value.replace(/\D/g, ""))} />
            </Campo>
            <Campo rotulo="Perguntas por mês" ajuda={`${formatarNumero(e.usou_agente)} feitas ao agente`}>
              <Input inputMode="numeric" value={agente} onChange={(ev) => setAgente(ev.target.value.replace(/\D/g, ""))} />
            </Campo>
            {mudou && <Button type="submit" size="sm" className="justify-self-start" disabled={isPending}>Salvar limite</Button>}
          </form>
        </li>
      )}
    </>
  );
}

/** O que ela respondeu ao entrar. Quem ainda não respondeu não ganha um bloco vazio. */
function Perfil({ perfil: p }: { perfil: PerfilDaEmpresa }) {
  return (
    <BlocoDeDados titulo="Sobre a empresa" itens={[
      ["WhatsApp", p.whatsapp && <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">{formatarTelefone(p.whatsapp)}</a>],
      ["Ramo", p.ramo],
      ["Equipe", p.equipe && (p.equipe === SO_EU ? "Uma pessoa" : `${p.equipe} pessoas`)],
      ["Clientes chegam por", p.canais.join(", ")],
      ["Antes usava", p.anotados],
      ["O que atrapalha", p.dor],
    ]} />
  );
}

function Detalhes({ detalhe: { pessoas, registro } }: { detalhe: DetalheDaEmpresa }) {
  return (
    <>
      {pessoas.length > 0 && (
        <section>
          <h3 className="vx-titulo-secao">Pessoas</h3>
          <ul className="mt-2 divide-y divide-border">
            {pessoas.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <Iniciais nome={p.nome || p.email} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{p.nome || p.email}</p>
                  <p className="truncate text-xs text-muted-foreground">{[PAPEL[p.papel ?? ""], p.nome && p.email].filter(Boolean).join(", ")}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{p.ultimo_acesso ? formatarTempoRelativo(p.ultimo_acesso) : "Nunca entrou"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {registro.length > 0 && (
        <section>
          <h3 className="vx-titulo-secao">O que você mudou aqui</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {registro.map((r, i) => (
              <li key={i} className="flex justify-between gap-4"><span>{r.acao}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatarDataHora(r.em)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Bloquear({ empresa: e, aoFechar }: { empresa: EmpresaCliente; aoFechar: () => void }) {
  const { mutateAsync: mudar, isPending } = useMudarEmpresa();
  const agir = useAcao();
  const [recado, setRecado] = useState("");
  const nome = nomeDaEmpresa(e);
  const bloquear = async (ev: FormEvent) => {
    ev.preventDefault();
    const texto = recado.trim();
    if (await agir(
      () => mudar({ id: e.id, fica: { bloqueada: true, recado: texto || null }, gravar: () => plataformaApi.bloquear(e.id, true, texto) }),
      { ok: "Empresa bloqueada", detalhe: nome, erro: "Não deu para bloquear" },
    )) aoFechar();
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !isPending) aoFechar(); }}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(ev) => void bloquear(ev)} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Bloquear {nome}?</DialogTitle>
            <DialogDescription>{e.pessoas > 1 ? `As ${formatarNumero(e.pessoas)} pessoas da empresa saem na hora.` : "A pessoa da empresa sai na hora."} Você libera quando quiser, e tudo volta como estava.</DialogDescription>
          </DialogHeader>
          <Campo rotulo="Recado para o cliente" ajuda="Aparece na tela de quem tentar entrar. Pode ficar vazio.">
            <Textarea rows={3} maxLength={500} value={recado} placeholder="Seu pagamento está em aberto. Fale com a gente para regularizar." onChange={(ev) => setRecado(ev.target.value)} />
          </Campo>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isPending} onClick={aoFechar}>Cancelar</Button>
            <Button type="submit" variant="destructive" disabled={isPending}>{isPending ? "Bloqueando…" : "Bloquear empresa"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
