import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Mail } from "@/components/icones";
import { corpoEmTexto } from "@/components/atendimento/conversas";
import { BotoesDeAcao } from "@/components/email/BotoesDeAcao";
import { naPasta, numeroDaPasta, PASTAS, pastaValida, type AcaoDoGmail, type Pasta } from "@/components/email/caixa";
import { LeituraDeEmail, type RascunhoDeResposta } from "@/components/email/LeituraDeEmail";
import { ListaDeEmails } from "@/components/email/ListaDeEmails";
import { useAcoesDeEmail } from "@/components/email/useAcoesDeEmail";
import { EmptyState, ErrorState } from "@/components/layout/EstadoDaLista";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useCorposDeEmail } from "@/hooks/queries/useAtendimento";
import { useContactsPicker } from "@/hooks/queries/useContacts";
import { useEmailConnections, useEmails, useEmailsNoTexto } from "@/hooks/queries/useEmails";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Email } from "@/lib/api/emails";
import { nomeDoContato } from "@/lib/contato-formato";
import { erroDaFuncao } from "@/lib/erro-supabase";
import { formatarDataHoraCurta, normalizarBusca, pluralizar } from "@/lib/formato";
import { cn } from "@/lib/utils";

/**
 * A CAIXA DE E-MAIL, ao lado das Conversas dentro do Atendimento: as pastas do Gmail, spam,
 * lixeira e anexos, que não são conversa em andamento. Pastas, lista e leitura, lado a lado.
 *
 * As regras moram em `components/email/caixa.ts` e as ações em `useAcoesDeEmail`.
 */

const POR_VEZ = 100;
const PREVIAS = 40;
const PASTAS_ESCONDIDAS = "vx-inbox-pastas-recolhidas";

export default function Inbox() {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();
  const agir = useAcao();
  const celular = useIsMobile();
  const acoes = useAcoesDeEmail();
  const [parametros, setParametros] = useSearchParams();

  const lista = useEmails();
  const conexoes = useEmailConnections();
  const { data: contatos = [] } = useContactsPicker();
  // A conta é sempre a da própria pessoa.
  const conta = conexoes.data?.find((c) => c.user_id === user?.id)?.email_address.toLowerCase() ?? "";

  /** Cada pessoa vê o que a própria conta trouxe, mais o histórico anterior a existir uma conta por pessoa. */
  const emails = useMemo(
    () => (lista.data ?? []).filter((e) => !e.synced_from || e.synced_from.toLowerCase() === conta),
    [lista.data, conta],
  );

  // A pasta e o e-mail aberto moram na URL: F5 e o botão voltar do celular funcionam.
  const pasta = pastaValida(parametros.get("pasta"));
  const idNaUrl = parametros.get("mensagem");
  const aberta = emails.find((e) => e.id === idNaUrl) ?? null;
  const mudar = (campos: Record<string, string | null>, opcoes = { replace: true }): void => setParametros((atual) => {
    const proximos = new URLSearchParams(atual);
    for (const [chave, valor] of Object.entries(campos)) if (valor) proximos.set(chave, valor); else proximos.delete(chave);
    return proximos;
  }, opcoes);

  const [busca, setBusca] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [quantos, setQuantos] = useState(POR_VEZ);
  const [ampla, setAmpla] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [removendo, setRemovendo] = useState<Email | null>(null);
  const [rascunhos, setRascunhos] = useState<Record<string, RascunhoDeResposta | null>>({});
  const [pastasVisiveis, setPastasVisiveis] = useState(() => localStorage.getItem(PASTAS_ESCONDIDAS) !== "1");
  const alternarPastas = () => {
    localStorage.setItem(PASTAS_ESCONDIDAS, pastasVisiveis ? "1" : "0");
    setPastasVisiveis(!pastasVisiveis);
  };

  const nomes = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of contatos) {
      const nome = nomeDoContato(c.first_name, c.last_name);
      m.set(c.id, nome);
      if (c.email) m.set(c.email.toLowerCase(), nome);
    }
    return m;
  }, [contatos]);
  const nomeDe = (e: Email) => {
    const endereco = (e.direction === "inbound" ? e.from_email : e.to_emails?.[0]) ?? "";
    return (e.contact_id && nomes.get(e.contact_id)) || nomes.get(endereco.toLowerCase()) || endereco || "Sem endereço";
  };

  const termo = useDeferredValue(normalizarBusca(busca.trim()));
  const [termoNoBanco, setTermoNoBanco] = useState("");
  useEffect(() => { const t = setTimeout(() => setTermoNoBanco(busca.trim()), 300); return () => clearTimeout(t); }, [busca]);
  const { data: comNoTexto } = useEmailsNoTexto(termoNoBanco);

  const daPasta = useMemo(() => {
    const doTexto = new Set(termo ? comNoTexto : []);
    return emails.filter((e) => naPasta(e, pasta) && (!termo || doTexto.has(e.id)
      || normalizarBusca([e.subject, e.from_email, ...(e.to_emails ?? []), nomeDe(e)].join(" ")).includes(termo)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emails, pasta, termo, comNoTexto, nomes]);
  const visiveis = daPasta.slice(0, quantos);
  const numeros = useMemo(() => Object.fromEntries(PASTAS.map((p) => [p.id, numeroDaPasta(emails, p.id)])) as Record<Pasta, number>, [emails]);

  const idsDasPrevias = useMemo(() => daPasta.slice(0, PREVIAS).map((e) => e.id).sort(), [daPasta]);
  const { data: corpos } = useCorposDeEmail(idsDasPrevias);
  const previas = useMemo(() => Object.fromEntries(Object.entries(corpos ?? {}).map(([id, html]) => [id, corpoEmTexto(html).replace(/\s+/g, " ").slice(0, 160)])), [corpos]);

  // Abrir é ler. Só na abertura: "Marcar como não lido" fecha a mensagem, e a marca tem que ficar.
  useEffect(() => {
    if (aberta && !aberta.is_read) void acoes.marcarLido(aberta.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta?.id]);

  if (!orgId) return <SemOrganizacao />;

  if (conexoes.isError) return <div className="flex flex-1 items-center justify-center p-6"><ErrorState onTentarNovamente={() => void conexoes.refetch()} /></div>;
  if (conexoes.data && !conta) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EmptyState
          icone={Mail} titulo="Seu e-mail ainda não está conectado"
          descricao="Conecte sua conta do Gmail para ler e responder daqui. O que você troca com contatos do CRM fica visível para a equipe."
          acao={<Button asChild><Link to="/settings/email">Conectar meu e-mail</Link></Button>}
        />
      </div>
    );
  }

  const trocarPasta = (p: Pasta) => { setMarcados(new Set()); setQuantos(POR_VEZ); mudar({ pasta: p === "inbox" ? null : p, mensagem: null }); };
  const abrir = (id: string) => mudar({ mensagem: id }, { replace: !celular || !!idNaUrl });
  const fechar = () => { setAmpla(false); mudar({ mensagem: null }); };
  const marcar = (id: string) => setMarcados((m) => { const n = new Set(m); if (!n.delete(id)) n.add(id); return n; });

  /** Quem saiu da pasta não fica aberto ao lado de uma lista em que não está mais. */
  const executar = async (ids: string[], acao: AcaoDoGmail) => {
    if (aberta && ids.includes(aberta.id) && acao !== "ler") fechar();
    setMarcados(new Set());
    await acoes.executar(ids, acao);
  };
  const mover = (ids: string[]) => (destino: { id: string; nome: string }) => {
    if (aberta && ids.includes(aberta.id)) fechar();
    setMarcados(new Set());
    return acoes.mover(ids, destino);
  };
  const estrela = (e: Email): void => void acoes.executar([e.id], e.is_starred ? "desfavoritar" : "favoritar");

  const adiar = async (e: Email, ate: Date | null) => {
    if (ate) fechar();
    await acoes.soNoCrm(e.id, { snoozed_until: ate?.toISOString() ?? null }, ate ? `Adiado até ${formatarDataHoraCurta(ate)}` : "De volta à caixa de entrada");
  };

  const sincronizar = async () => {
    setSincronizando(true);
    await agir(async () => {
      const res = await supabase.functions.invoke("gmail-sync", { body: { max: 50 } });
      const motivo = await erroDaFuncao(res);
      if (motivo) throw new Error(motivo);
      const novos = (res.data as { synced?: number } | null)?.synced ?? 0;
      acoes.reler();
      toast({ title: novos ? `${novos} ${pluralizar(novos, "e-mail novo", "e-mails novos")}` : "Nenhum e-mail novo" });
    }, { erro: "Não foi possível buscar no Gmail" });
    setSincronizando(false);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <nav aria-label="Pastas" className={cn("hidden w-52 shrink-0 overflow-y-auto border-r border-border p-2", pastasVisiveis && !ampla && "lg:block")}>
        <ul>
          {PASTAS.map((p) => {
            const ativa = p.id === pasta;
            return (
              <li key={p.id}>
                <button type="button" onClick={() => trocarPasta(p.id)} aria-current={ativa ? "true" : undefined}
                  className={cn("flex min-h-8 w-full items-center gap-3 rounded-md px-3 text-left text-sm outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    ativa && "bg-accent font-semibold text-accent-foreground hover:bg-accent")}>
                  <p.icone aria-hidden="true" filled={ativa} className={cn("h-4 w-4 shrink-0", !ativa && "text-muted-foreground")} />
                  <span className="min-w-0 flex-1 truncate">{p.rotulo}</span>
                  {numeros[p.id] > 0 && <span className="text-xs tabular-nums">{numeros[p.id]}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <ListaDeEmails
        className={cn("w-full md:w-[21.5rem] md:shrink-0 md:border-r md:border-border", idNaUrl ? "hidden md:flex" : "flex", ampla && "md:hidden")}
        emails={visiveis} total={daPasta.length} pasta={pasta} onPasta={trocarPasta} numeros={numeros}
        nomeDe={nomeDe} previas={previas} aberta={aberta?.id ?? null} marcados={marcados}
        onAbrir={abrir} onMarcar={marcar} onEstrela={estrela}
        onMarcarTodos={() => setMarcados(marcados.size ? new Set() : new Set(visiveis.map((e) => e.id)))}
        acoes={<BotoesDeAcao emails={emails.filter((e) => marcados.has(e.id))} onAgir={(a) => void executar([...marcados], a)} onMover={mover([...marcados])} />}
        busca={busca} onBusca={(v) => { setBusca(v); setMarcados(new Set()); setQuantos(POR_VEZ); }}
        pastasVisiveis={pastasVisiveis} onAlternarPastas={alternarPastas}
        sincronizando={sincronizando} onSincronizar={() => void sincronizar()}
        carregando={lista.isLoading || conexoes.isLoading} erro={lista.isError} onTentarDeNovo={() => void lista.refetch()}
        onMostrarMais={() => setQuantos((q) => q + POR_VEZ)}
      />

      <section aria-label="E-mail aberto" className={cn("min-h-0 min-w-0 flex-1 flex-col bg-background md:flex", idNaUrl ? "flex" : "hidden")}>
        {aberta ? (
          <LeituraDeEmail
            key={aberta.id} email={aberta} nome={nomeDe(aberta)} minhaConta={conta}
            ampla={ampla} onAmpla={() => setAmpla(!ampla)} onFechar={fechar}
            rascunho={rascunhos[aberta.id] ?? null} onRascunho={(r) => setRascunhos((todos) => ({ ...todos, [aberta.id]: r }))}
            onAgir={(a) => void executar([aberta.id], a)} onMover={mover([aberta.id])}
            onEstrela={() => estrela(aberta)}
            onImportante={() => void acoes.soNoCrm(aberta.id, { importance: aberta.importance === "high" ? null : "high" })}
            onAdiar={(ate) => void adiar(aberta, ate)} onRemover={() => setRemovendo(aberta)}
            onEnviado={() => { setRascunhos((todos) => ({ ...todos, [aberta.id]: null })); acoes.reler(); toast({ title: "E-mail enviado" }); }}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
            <Mail aria-hidden="true" className="mb-2 h-10 w-10 text-muted-foreground" />
            {idNaUrl && lista.isLoading ? <p role="status" className="text-sm text-muted-foreground">Abrindo e-mail…</p> : <>
              <p className="text-base font-semibold">{idNaUrl ? "E-mail não encontrado" : "Selecione um e-mail"}</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                {idNaUrl ? "Ele pode ter sido removido ou estar na conta de outra pessoa."
                  : numeros.inbox > 0 ? `${numeros.inbox} ${pluralizar(numeros.inbox, "não lido", "não lidos")} na caixa de entrada.` : "Tudo lido na caixa de entrada."}
              </p>
              {idNaUrl && <Button variant="outline" size="sm" className="mt-3" onClick={fechar}>Voltar aos e-mails</Button>}
            </>}
          </div>
        )}
      </section>

      <ConfirmarExclusao
        aberto={!!removendo} titulo="Remover este e-mail do CRM?" rotulo="Remover" onFechar={() => setRemovendo(null)}
        onConfirmar={async () => { if (removendo && await acoes.remover(removendo.id)) { setRemovendo(null); fechar(); } }}
      >
        “{removendo?.subject || "(sem assunto)"}” some do CRM. No Gmail ele continua na lixeira, que o Google esvazia em 30 dias.
      </ConfirmarExclusao>
    </div>
  );
}
