import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, MessagesSquare, PanelRight } from "@/components/icones";

import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { Avatar, ListaDeConversas } from "@/components/atendimento/ListaDeConversas";
import { Mensagens, type EnvioPendente } from "@/components/atendimento/Mensagens";
import { CadastrarContato, PainelDoContato } from "@/components/atendimento/PainelDoContato";
import { Responsavel } from "@/components/atendimento/Responsavel";
import { Resposta, type EnvioDeModelo } from "@/components/atendimento/Resposta";
import {
  assuntoDaResposta, CANAIS, corpoEmTexto, filtrarConversas, janelaDaConversa, montarConversas, rotuloDaConversa,
  type Conversa, type Fila, type Filtro,
} from "@/components/atendimento/conversas";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOrg } from "@/hooks/useOrg";
import { useToast } from "@/hooks/use-toast";
import {
  useAtendimento, useAtendimentoAoVivo, useCanaisConectados, useCorposDeEmail, useMarcarConversaLida,
} from "@/hooks/queries/useAtendimento";
import { useMembers } from "@/hooks/queries/useMembers";
import { enviarPeloCanal, ROTULO_CANAL, type CanalAtendimento } from "@/lib/api/atendimento";
import { formatarTelefone } from "@/lib/contato-formato";
import { mensagemErro } from "@/lib/erro-supabase";
import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";
import { cn } from "@/lib/utils";

/**
 * ATENDIMENTO: e-mail, WhatsApp e Instagram numa tela só.
 *
 * Quem atende pensa em QUEM está esperando resposta, não no aplicativo por onde a
 * pergunta chegou: o canal é um FILTRO, e as rotas antigas de cada canal
 * redirecionam para cá com ele aplicado.
 *
 * O QUE CONTINUA SEPARADO, de propósito:
 *
 * - a CONVERSA. Mesma pessoa no WhatsApp e no Instagram são duas conversas: cada
 *   canal tem janela e rota de envio próprias, e uma pode estar aberta enquanto a
 *   outra fechou. O painel do contato mostra as outras, com um clique;
 * - a JANELA. São regras diferentes da Meta (ver `janelaDaConversa`);
 * - a CAIXA DE E-MAIL COMPLETA, na outra aba (`/inbox`): pastas, spam, lixeira e anexos.
 *
 * As regras moram em `components/atendimento/conversas.ts`, sem React e testadas.
 */

const FILAS: Fila[] = ["todas", "minhas", "sem-responsavel", "nao-lidas", "aguardando"];
const PREVIAS = 40;

export default function Atendimento() {
  const { orgId } = useOrg();
  const { user } = useAuth();
  const { toast } = useToast();
  const celular = useIsMobile();
  const [parametros, setParametros] = useSearchParams();

  const { data, isLoading, isError, refetch } = useAtendimento();
  const { data: conectados } = useCanaisConectados();
  const marcarLida = useMarcarConversaLida();
  useAtendimentoAoVivo();
  const eu = user?.id ?? null;
  const { data: membros } = useMembers();
  const nomes = useMemo(() => Object.fromEntries((membros ?? []).map((m) => [m.id, m.name || m.email || ""])), [membros]);
  const whatsappLivre = !!conectados?.whatsappLivre;

  /*
   * Conversa, filtros e busca moram na URL: F5 não tira a pessoa da conversa e o
   * link vai para o colega. Tudo numa chamada SÓ -- duas seguidas partem da mesma
   * URL antiga, e a segunda apaga a primeira (era o que fazia "Também em: WhatsApp"
   * perder a conversa).
   */
  const mudar = (campos: Record<string, string | null>, opcoes = { replace: true }) => {
    setParametros((atual) => {
      const proximos = new URLSearchParams(atual);
      for (const [chave, valor] of Object.entries(campos)) {
        if (valor) proximos.set(chave, valor);
        else proximos.delete(chave);
      }
      return proximos;
    }, opcoes);
  };
  const threadNaUrl = parametros.get("thread");
  const canalNaUrl = parametros.get("canal") as CanalAtendimento;
  const filtro: Filtro = CANAIS.includes(canalNaUrl) ? canalNaUrl : "todos";
  const filaNaUrl = parametros.get("fila") as Fila;
  const fila: Fila = FILAS.includes(filaNaUrl) ? filaNaUrl : "todas";

  // O que se digita fica no estado e desce para a URL depois de uma pausa: campo
  // controlado pela URL perdia letra em quem digita rápido.
  const buscaNaUrl = parametros.get("q") ?? "";
  const [busca, setBusca] = useState(buscaNaUrl);
  useEffect(() => {
    if (busca === buscaNaUrl) return;
    const t = setTimeout(() => mudar({ q: busca || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca]);

  const conversas = useMemo(() => montarConversas(data?.mensagens ?? [], data?.contatos ?? {}), [data]);

  // Enquanto as mensagens carregam não há conversa para casar; a URL é mantida e a
  // seleção aparece quando a lista chega. A forma curta (só o id, o telefone ou o
  // endereço) também vale, para link escrito à mão e para as rotas antigas.
  const aberta = useMemo<Conversa | null>(() => {
    if (!threadNaUrl) return null;
    const ordem = filtro === "todos" ? CANAIS : [filtro];
    return conversas.find((c) => c.key === threadNaUrl)
      ?? ordem.map((canal) => conversas.find((c) => c.key === `${canal}:${threadNaUrl}`)).find(Boolean)
      ?? null;
  }, [conversas, threadNaUrl, filtro]);

  const { visiveis, contagens } = useMemo(() => {
    const doCanal = filtrarConversas(conversas, { canal: filtro, fila: "todas", busca });
    const porFila = Object.fromEntries(FILAS.map((f) => [f, filtrarConversas(doCanal, { canal: "todos", fila: f, busca: "", eu })])) as Record<Fila, Conversa[]>;
    let visiveis = porFila[fila];
    // Abrir uma conversa em "Não lidas" a torna lida: sem isto ela sumiria da lista
    // debaixo do cursor de quem acabou de clicar.
    if (aberta && fila !== "todas" && !visiveis.includes(aberta) && doCanal.includes(aberta)) {
      visiveis = doCanal.filter((c) => c === aberta || visiveis.includes(c));
    }
    return { visiveis, contagens: Object.fromEntries(FILAS.map((f) => [f, porFila[f].length])) as Record<Fila, number> };
  }, [conversas, filtro, fila, busca, aberta, eu]);

  // ---------- corpos de e-mail: só o que está na tela ----------
  const idsDasPrevias = useMemo(() => visiveis.filter((c) => c.canal === "email").slice(0, PREVIAS).map((c) => c.ultima.id).sort(), [visiveis]);
  const { data: corposDasPrevias } = useCorposDeEmail(idsDasPrevias);
  const previas = useMemo(() => Object.fromEntries(
    Object.entries(corposDasPrevias ?? {}).map(([id, html]) => [id, corpoEmTexto(html).replace(/\s+/g, " ").slice(0, 160)]),
  ), [corposDasPrevias]);
  const idsAbertos = useMemo(() => (aberta?.canal === "email" ? aberta.mensagens.map((m) => m.id) : []), [aberta]);
  const { data: corposAbertos } = useCorposDeEmail(idsAbertos);

  // ---------- abrir é ler ----------
  const naoLidas = aberta?.mensagens.filter((m) => m.direction === "inbound" && !m.lido).map((m) => m.id) ?? [];
  const chaveDasNaoLidas = naoLidas.join();
  useEffect(() => {
    if (!aberta || naoLidas.length === 0) return;
    const ler = () => {
      // Aba em segundo plano não é leitura.
      if (document.visibilityState !== "visible") return;
      marcarLida.mutate({ canal: aberta.canal, contactId: aberta.contact_id, identidade: aberta.identidade, ids: naoLidas });
    };
    ler();
    document.addEventListener("visibilitychange", ler);
    return () => document.removeEventListener("visibilitychange", ler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta?.key, chaveDasNaoLidas]);

  /** Um rascunho POR CONVERSA: com um só, o texto de uma pessoa ia parar na outra. */
  const chaveDosRascunhos = `atendimento:${user?.id ?? ""}`;
  const [rascunhos, setRascunhos] = useState<Record<string, string>>(() => lerRascunho(chaveDosRascunhos, {}));
  // Guardados: ir ver a ficha da pessoa e voltar não pode apagar a resposta pela metade.
  useEffect(() => {
    const comTexto = Object.entries(rascunhos).filter(([, texto]) => texto.trim());
    guardarRascunho(chaveDosRascunhos, comTexto.length > 0 ? Object.fromEntries(comTexto) : null);
  }, [chaveDosRascunhos, rascunhos]);
  const [pendentes, setPendentes] = useState<Record<string, EnvioPendente[]>>({});
  const [erros, setErros] = useState<Record<string, string | null>>({});
  const [cadastrando, setCadastrando] = useState(false);
  const [fichaAberta, setFichaAberta] = useState(false);
  const [painel, setPainel] = useState(() => { try { return localStorage.getItem("vionex-painel-atendimento") !== "0"; } catch { return true; } });
  const numeroDoEnvio = useRef(0);

  const alternarPainel = () => {
    setPainel(!painel);
    try { localStorage.setItem("vionex-painel-atendimento", painel ? "0" : "1"); } catch { /* preferência, não requisito */ }
  };

  async function enviar(conversa: Conversa, texto: string, modelo?: EnvioDeModelo) {
    const key = conversa.key;
    const pendente = { id: `envio-${++numeroDoEnvio.current}`, texto, created_at: new Date().toISOString() };
    setPendentes((p) => ({ ...p, [key]: [...(p[key] ?? []), pendente] }));
    try {
      await enviarPeloCanal({
        canal: conversa.canal, texto, modelo,
        contactId: conversa.contact_id,
        dealId: conversa.deal_id,
        identidade: conversa.identidade,
        assunto: conversa.canal === "email" ? assuntoDaResposta(conversa.ultimo_assunto) : null,
        emResposta: [...conversa.mensagens].reverse().find((m) => m.message_id)?.message_id ?? null,
        orgId: orgId!,
        userId: user?.id ?? null,
      });
      // Relê antes de tirar o pendente: com o tempo real fora do ar, a mensagem
      // enviada sumia da tela até recarregar.
      await refetch();
    } finally {
      setPendentes((p) => ({ ...p, [key]: (p[key] ?? []).filter((x) => x.id !== pendente.id) }));
    }
  }

  async function responder() {
    if (!aberta || !orgId || !janelaDaConversa(aberta, Date.now(), whatsappLivre).podeEnviar) return;
    const { key } = aberta;
    const texto = (rascunhos[key] ?? "").trim();
    if (!texto || pendentes[key]?.length) return;
    setRascunhos((r) => ({ ...r, [key]: "" }));
    setErros((x) => ({ ...x, [key]: null }));
    try {
      await enviar(aberta, texto);
    } catch (e) {
      setErros((x) => ({ ...x, [key]: mensagemErro(e) }));
      // Devolve o texto à conversa DELE, mesmo que outra esteja aberta agora.
      setRascunhos((r) => ({ ...r, [key]: r[key] ? `${texto}\n${r[key]}` : texto }));
    }
  }

  async function enviarModelo(modelo: EnvioDeModelo) {
    if (!aberta || !orgId) return;
    // Quem mostra a falha é a janela do modelo, que continua aberta e preenchida.
    await enviar(aberta, `[template:${modelo.nome}]`, modelo);
  }

  if (!orgId) return <SemOrganizacao />;

  // No celular a conversa entra no histórico, para o "voltar" do aparelho fechá-la.
  const abrir = (key: string) => mudar({ thread: key }, { replace: !celular || !!threadNaUrl });
  const trocarFiltro = (f: Filtro) => mudar({ canal: f === "todos" ? null : f, ...(aberta && f !== "todos" && aberta.canal !== f ? { thread: null } : {}) });
  const outrosCanais = aberta?.contact_id ? conversas.filter((c) => c.contact_id === aberta.contact_id && c.key !== aberta.key) : [];

  /** Só o canal que o filtro mostra: três avisos de uma vez cobririam a lista de quem usa só e-mail. */
  const desconectado = filtro === "whatsapp" && conectados?.whatsapp === false ? "WhatsApp"
    : filtro === "instagram" && conectados?.instagram === false ? "Instagram" : null;

  const nome = aberta ? rotuloDaConversa(aberta) : "";
  const endereco = !aberta ? "" : aberta.canal === "whatsapp" ? formatarTelefone(aberta.identidade)
    : aberta.canal === "instagram" ? (aberta.contato?.instagram_username ? `@${aberta.contato.instagram_username}` : "")
      : aberta.identidade;
  const ficha = aberta && (
    <PainelDoContato
      conversa={aberta} outrosCanais={outrosCanais}
      onAbrirConversa={(c) => { setFichaAberta(false); mudar({ thread: c.key, canal: null }); }}
      onCadastrar={() => { setFichaAberta(false); setCadastrando(true); }}
    />
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <ListaDeConversas
        className={cn("w-full md:flex md:w-[21.5rem] md:shrink-0 md:border-r md:border-border", threadNaUrl ? "hidden" : "flex")}
        conversas={visiveis} previas={previas} contagens={contagens} eu={eu} nomes={nomes}
        selecionada={aberta?.key ?? null} onAbrir={abrir}
        filtro={filtro} onFiltro={trocarFiltro}
        fila={fila} onFila={(f) => mudar({ fila: f === "todas" ? null : f })}
        busca={busca} onBusca={setBusca}
        onLimpar={() => { setBusca(""); mudar({ q: null, canal: null, fila: null }); }}
        carregando={isLoading} erro={isError} onTentarDeNovo={() => void refetch()}
        aviso={desconectado && (
          <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-xs">
            <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-warning" />
            <span>{desconectado} ainda não está conectado. <Link to="/settings/integrations" className="font-semibold underline">Conectar</Link></span>
          </p>
        )}
      />

      <section aria-label="Conversa" className={cn("min-h-0 min-w-0 flex-1 flex-col bg-background md:flex", threadNaUrl ? "flex" : "hidden")}>
        {!aberta ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
            <MessagesSquare aria-hidden="true" className="mb-2 h-10 w-10 text-muted-foreground" />
            {threadNaUrl && isLoading ? <p role="status" className="text-sm text-muted-foreground">Abrindo conversa…</p> : <>
              <p className="text-base font-semibold">{threadNaUrl && !isError ? "Conversa não encontrada" : "Selecione uma conversa"}</p>
              <p className="max-w-xs text-sm text-muted-foreground">
                {threadNaUrl && !isError ? "Ela pode ter sido movida ou não fazer parte desta organização."
                  : contagens.aguardando > 0 ? `${contagens.aguardando} ${contagens.aguardando === 1 ? "está" : "estão"} aguardando resposta.` : "Ninguém está aguardando resposta."}
              </p>
              {threadNaUrl && <Button variant="outline" size="sm" className="mt-3" onClick={() => mudar({ thread: null })}>Voltar às conversas</Button>}
            </>}
          </div>
        ) : <>
          <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-card px-3 md:px-5">
            {/* No celular a conversa toma a tela toda; sem isto não havia volta. */}
            <Button variant="ghost" size="icon" className="-mr-1 shrink-0 max-md:h-11 max-md:w-11 md:hidden" aria-label="Voltar para a lista" onClick={() => mudar({ thread: null })}>
              <ArrowLeft aria-hidden="true" className="!size-5" />
            </Button>
            <Avatar conversa={aberta} tamanho="md" destaque />
            <div className="min-w-0 flex-1">
              <h2 className="truncate vx-titulo-item">{nome}</h2>
              <p className="truncate text-xs text-muted-foreground">
                {ROTULO_CANAL[aberta.canal]}{endereco && endereco !== nome ? ` · ${endereco}` : ""}
              </p>
            </div>
            {aberta.contact_id && aberta.contato && <Responsavel contactId={aberta.contact_id} ownerId={aberta.contato.owner_id} className="shrink-0 max-md:hidden" />}
            <Button variant="ghost" size="icon" className="hidden xl:inline-flex" aria-label="Dados do contato" aria-pressed={painel} title={painel ? "Ocultar dados do contato" : "Mostrar dados do contato"} onClick={alternarPainel}>
              <PanelRight aria-hidden="true" filled={painel} className="!size-5" />
            </Button>
            <Button variant="ghost" size="icon" className="max-md:h-11 max-md:w-11 xl:hidden" aria-label="Abrir dados do contato" onClick={() => setFichaAberta(true)}>
              <PanelRight aria-hidden="true" className="!size-5" />
            </Button>
          </header>
          <Mensagens conversa={aberta} nome={nome} eu={eu} nomes={nomes} corpos={corposAbertos} pendentes={pendentes[aberta.key] ?? []} />
          <Resposta
            conversa={aberta} whatsappLivre={whatsappLivre} rascunho={rascunhos[aberta.key] ?? ""}
            onRascunho={(v) => setRascunhos((r) => ({ ...r, [aberta.key]: v }))}
            erro={erros[aberta.key] ?? null}
            enviando={!!pendentes[aberta.key]?.length}
            onEnviar={() => void responder()} onEnviarModelo={enviarModelo}
          />
        </>}
      </section>

      {aberta && painel && <div className="hidden w-[19rem] shrink-0 border-l border-border xl:block">{ficha}</div>}
      <Sheet open={fichaAberta && !!aberta} onOpenChange={setFichaAberta}>
        <SheetContent className="w-[20rem] gap-0 p-0 sm:p-0" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Dados do contato</SheetTitle>
          {ficha}
        </SheetContent>
      </Sheet>
      {aberta && cadastrando && (
        <CadastrarContato
          conversa={aberta} onFechar={() => setCadastrando(false)}
          onCadastrado={(id) => { setCadastrando(false); mudar({ thread: `${aberta.canal}:${id}` }); toast({ title: "Contato cadastrado" }); }}
        />
      )}
    </div>
  );
}
