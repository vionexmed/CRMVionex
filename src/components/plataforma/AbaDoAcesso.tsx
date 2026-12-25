import { useState, type FormEvent } from "react";
import { Bot, FileText, Instagram, Mail, MessageCircle, Phone, ShieldOff, Webhook, type TipoIcone } from "@/components/icones";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useEmpresaCliente, useMudarEmpresa } from "@/hooks/queries/usePlataforma";
import { useAcao } from "@/hooks/useAcao";
import type { Recurso } from "@/lib/api/acesso";
import { nomeDaEmpresa, plataformaApi, type EmpresaCliente } from "@/lib/api/plataforma";
import { formatarDataHora, formatarNumero, pluralizar } from "@/lib/formato";

const RECURSO: { id: Recurso; nome: string; icone: TipoIcone; uso?: [um: string, muitos?: string] }[] = [
  { id: "whatsapp", nome: "WhatsApp", icone: MessageCircle, uso: ["mensagem", "mensagens"] },
  { id: "instagram", nome: "Instagram", icone: Instagram, uso: ["mensagem", "mensagens"] },
  { id: "email", nome: "E-mail", icone: Mail, uso: ["e-mail"] },
  { id: "ligacao", nome: "Ligações", icone: Phone, uso: ["ligação", "ligações"] },
  { id: "orcamento", nome: "Orçamento por link", icone: FileText, uso: ["orçamento"] },
  { id: "api", nome: "API e avisos para outros sistemas", icone: Webhook },
];
/** O que a empresa pode usar, os limites da IA, o bloqueio e o que já foi mudado. */
export function AbaDoAcesso({ empresa: e }: { empresa: EmpresaCliente }) {
  const { data } = useEmpresaCliente(e.id);
  const { mutateAsync: mudar } = useMudarEmpresa();
  const agir = useAcao();
  const [bloqueando, setBloqueando] = useState(false);
  const alternar = (r: (typeof RECURSO)[number], ligado: boolean): void => void agir(
    () => mudar({ id: e.id, fica: { desligados: ligado ? e.desligados.filter((d) => d !== r.id) : [...e.desligados, r.id] }, gravar: () => plataformaApi.recurso(e.id, r.id, ligado) }),
    { erro: ligado ? "Não deu para ligar" : "Não deu para desligar" },
  );
  return (
    <>
      <section>
        <h3 className="vx-titulo-secao">O que a empresa pode usar</h3>
        <ul className="mt-2 divide-y divide-border">
          {RECURSO.map((r) => {
            const usos = r.uso && r.id !== "api" ? data?.uso[r.id] ?? 0 : 0;
            const apoio = [e.conexoes.includes(r.id) && "Conectado", usos > 0 && `${formatarNumero(usos)} ${pluralizar(usos, r.uso![0], r.uso![1])} em 30 dias`].filter(Boolean).join(", ");
            return (
              <LinhaDeRecurso key={r.id} nome={r.nome} icone={r.icone} apoio={apoio}>
                <Switch checked={!e.desligados.includes(r.id)} onCheckedChange={(v) => alternar(r, v)} aria-label={r.nome} />
              </LinhaDeRecurso>
            );
          })}
          <IaDaEmpresa key={`${e.limite_sugestoes}:${e.limite_agente}`} empresa={e} />
        </ul>
      </section>

      {!!data?.registro.length && (
        <section>
          <h3 className="vx-titulo-secao">O que você mudou aqui</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {data.registro.map((r, i) => (
              <li key={i} className="flex justify-between gap-4"><span>{r.acao}</span><span className="shrink-0 tabular-nums text-muted-foreground">{formatarDataHora(r.em)}</span></li>
            ))}
          </ul>
        </section>
      )}

      {!e.bloqueada && (
        <section className="border-t border-border pt-6">
          <h3 className="vx-titulo-secao">Bloquear a empresa</h3>
          <p className="mt-1 text-sm text-muted-foreground">Todos saem na hora, e nada mais é enviado por ela. Nenhum dado é apagado, e o que chegar de cliente continua sendo guardado.</p>
          <Button variant="outline" className="mt-3 text-destructive" onClick={() => setBloqueando(true)}><ShieldOff aria-hidden="true" />Bloquear</Button>
        </section>
      )}
      {bloqueando && <Bloquear empresa={e} aoFechar={() => setBloqueando(false)} />}
    </>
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
