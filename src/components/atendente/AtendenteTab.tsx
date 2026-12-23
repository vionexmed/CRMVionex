import { useEffect, useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bot, ChevronDown, CalendarClock, List, MessageSquare, Moon, Sparkles, UsersRound, Zap, type TipoIcone } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import { useAtendente, useEstadoDoAtendente, useSalvarAtendente } from "@/hooks/queries/useAtendente";
import { useCanaisConectados } from "@/hooks/queries/useAtendimento";
import { useAcao } from "@/hooks/useAcao";
import { lerConfig, type Config } from "@/lib/atendente";
import { formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";
import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";
import { cn } from "@/lib/utils";
import { EditorBoasVindas, EditorEquipe, EditorForaDoHorario, EditorGeral, EditorIa, EditorMenu, EditorRespostas } from "./modulos";
import { Simulador } from "./Simulador";

type ComChave = "boas_vindas" | "fora_do_horario" | "respostas" | "menu" | "ia";

export function AtendenteTab() {
  const { data, isPending, isError, refetch } = useAtendente();
  if (isError) return <ErrorState titulo="Não foi possível carregar o atendimento automático" onTentarNovamente={() => void refetch()} />;
  if (isPending) return <LoadingState linhas={6} />;
  return <Montagem gravado={data} />;
}

function Montagem({ gravado }: { gravado: ReturnType<typeof useAtendente>["data"] }) {
  const { user } = useAuth();
  const { data: canais } = useCanaisConectados();
  const { data: estado } = useEstadoDoAtendente();
  const salvar = useSalvarAtendente();
  const agir = useAcao();
  const titulo = useId();
  const chaveDoRascunho = `atendente:${user?.id ?? ""}`;
  const salva = lerConfig(gravado?.config);
  /** Guardado: ir buscar um preço em Produtos e voltar não pode apagar o que foi escrito. */
  const [rascunho, setRascunho] = useState<Config | null>(() => { const r = lerRascunho<Config | null>(chaveDoRascunho, null); return r && lerConfig(r); });
  const [aberto, setAberto] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);
  const c = rascunho ?? salva;
  const mudou = !!rascunho && JSON.stringify(rascunho) !== JSON.stringify(salva);
  useEffect(() => guardarRascunho(chaveDoRascunho, mudou ? rascunho : null), [chaveDoRascunho, mudou, rascunho]);

  const ligado = gravado?.ligado ?? false;
  const mudar = (m: Partial<Config>) => setRascunho((r) => ({ ...(r ?? salva), ...m }));
  const editor = <K extends ComChave | "equipe">(k: K) => ({ v: c[k], mudar: (m: Partial<Config[K]>) => setRascunho((r) => { const base = r ?? salva; return { ...base, [k]: { ...base[k], ...m } }; }) });
  const gravar = async (proximo: boolean, textos: { ok: string; erro: string }) => {
    if (await agir(() => salvar.mutateAsync({ ligado: proximo, config: c }), textos)) setRascunho(null);
  };

  const semResposta = !(["boas_vindas", "fora_do_horario", "respostas", "menu", "ia"] as const).some((k) => c[k].ligado);
  const abertos = c.horario.filter((h) => h.aberto).length;
  const respostas = c.respostas.itens.filter((r) => r.texto.trim()).length, opcoes = c.menu.opcoes.filter((o) => o.titulo.trim()).length;

  const modulos: { id: string; icone: TipoIcone; nome: string; resumo: string; ligado?: { valor: boolean; mudar: (v: boolean) => void }; alerta?: boolean; corpo: ReactNode }[] = [
    { id: "geral", icone: CalendarClock, nome: "Quem e quando", resumo: `${c.publico === "todos" ? "Todo mundo que escrever" : "Só leads e contatos novos"}. Aberto ${abertos} ${pluralizar(abertos, "dia")} por semana.`, corpo: <EditorGeral v={c} mudar={mudar} /> },
    { id: "boas_vindas", icone: MessageSquare, nome: "Boas-vindas", resumo: "A primeira resposta, no mesmo instante.", corpo: <EditorBoasVindas {...editor("boas_vindas")} /> },
    { id: "fora_do_horario", icone: Moon, nome: "Fora do horário", resumo: "Avisa que está fechado e quando a equipe volta.", corpo: <EditorForaDoHorario {...editor("fora_do_horario")} /> },
    { id: "respostas", icone: Zap, nome: "Respostas prontas", resumo: respostas ? `${respostas} ${pluralizar(respostas, "resposta")} por palavra.` : "Escreveu “preço”, recebe a sua resposta sobre preço.", corpo: <EditorRespostas {...editor("respostas")} /> },
    { id: "menu", icone: List, nome: "Menu de opções", resumo: opcoes ? `${opcoes} ${pluralizar(opcoes, "opção", "opções")}. Com a IA ligada, quem já chega perguntando pula o menu.` : "A pessoa escolhe um número.", corpo: <EditorMenu {...editor("menu")} /> },
    { id: "ia", icone: Sparkles, nome: "Atendente com IA", alerta: c.ia.ligado && !!estado && !estado.chave, resumo: c.ia.ligado && estado && !estado.chave ? "Falta a chave da IA para ela responder." : "Conversa, tira dúvidas e descobre o que a pessoa quer.", corpo: <EditorIa {...editor("ia")} /> },
    { id: "equipe", icone: UsersRound, nome: "Passar para a equipe", resumo: "Chama alguém, conta o que já foi dito e para de responder.", corpo: <EditorEquipe {...editor("equipe")} /> },
  ];
  for (const m of modulos) {
    if (m.id === "geral" || m.id === "equipe") continue;
    const k = m.id as ComChave;
    m.ligado = { valor: c[k].ligado, mudar: (v) => { editor(k).mudar({ ligado: v }); if (v) setAberto(k); } };
  }

  return (
    <>
      <Card>
        <CardContent className="space-y-3 pt-[var(--respiro)]">
          <div className="flex items-start gap-3">
            <Bot aria-hidden="true" filled={ligado} className={cn("mt-0.5 h-5 w-5 shrink-0", ligado ? "text-primary" : "text-muted-foreground")} />
            <div className="min-w-0 flex-1">
              <h2 id={titulo} className="vx-titulo-item">Responder o WhatsApp sozinho</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {!ligado ? "Desligado. Monte abaixo, teste e ligue quando estiver do seu jeito."
                  : gravado?.respostas ? `Respondeu ${formatarNumero(gravado.respostas)} ${pluralizar(gravado.respostas, "vez", "vezes")}, a última ${formatarTempoRelativo(gravado.ultima_em)}.`
                  : "Ligado. Responde a próxima mensagem que chegar."}
              </p>
            </div>
            <Switch aria-labelledby={titulo} checked={ligado} disabled={salvar.isPending || (!ligado && semResposta)} className="mt-0.5 shrink-0"
              onCheckedChange={(v) => void gravar(v, { ok: `Atendimento automático ${v ? "ligado" : "desligado"}`, erro: "Não foi possível mudar o atendimento automático" })} />
          </div>
          {canais?.whatsapp === false && (
            <BarraDeMensagem tom="atencao" acao={<Button variant="ghost" size="sm" asChild><Link to="/settings/integrations">Conectar</Link></Button>}>O WhatsApp da empresa ainda não está conectado.</BarraDeMensagem>
          )}
          {ligado && gravado?.ultimo_erro && <BarraDeMensagem tom="perigo">A última resposta falhou: {gravado.ultimo_erro}</BarraDeMensagem>}
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 min-[1400px]:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <p className="mb-2 flex items-center justify-between gap-3 text-sm text-muted-foreground">
            Quando chega uma mensagem, nesta ordem:
            <Button variant="outline" size="sm" className="min-[1400px]:hidden" onClick={() => setTestando(true)}>Testar</Button>
          </p>
          <ol>
            {modulos.map((m, i) => <Modulo key={m.id} {...m} ultimo={i === modulos.length - 1} aberto={aberto === m.id} alternar={() => setAberto(aberto === m.id ? null : m.id)} />)}
          </ol>
        </div>
        <Simulador config={c} className="sticky top-0 h-[min(38rem,calc(100dvh-9rem))] max-[1399px]:hidden" />
      </div>
      <Sheet open={testando} onOpenChange={setTestando}>
        <SheetContent className="flex w-full flex-col p-0 pt-10 sm:max-w-md sm:p-0 sm:pt-10" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Testar o atendente</SheetTitle>
          {testando && <Simulador config={c} className="flex-1 rounded-none shadow-none" />}
        </SheetContent>
      </Sheet>

      {mudou && (
        <div role="region" aria-label="Alterações não salvas" className="sticky bottom-0 z-10 flex items-center gap-2 rounded-lg border border-border bg-card py-2 pl-4 pr-2 shadow-pop">
          <p className="min-w-0 flex-1 truncate text-sm">Alterações não salvas</p>
          <Button variant="outline" disabled={salvar.isPending} onClick={() => setRascunho(null)}>Descartar</Button>
          <Button disabled={salvar.isPending} onClick={() => void gravar(ligado, { ok: "Atendimento automático salvo", erro: "Não foi possível salvar" })}>Salvar</Button>
        </div>
      )}
    </>
  );
}

function Modulo({ icone: Icone, nome, resumo, ligado, alerta, corpo, ultimo, aberto, alternar }: {
  icone: TipoIcone; nome: string; resumo: string; ligado?: { valor: boolean; mudar: (v: boolean) => void }; alerta?: boolean; corpo: ReactNode; ultimo: boolean; aberto: boolean; alternar: () => void;
}) {
  const id = useId();
  const ativo = ligado?.valor ?? true;
  return (
    <li className={cn("relative", !ultimo && "pb-3")}>
      {/* O fio que liga um módulo ao seguinte. */}
      {!ultimo && <span aria-hidden="true" className="absolute bottom-0 left-9 h-3 w-px bg-border" />}
      <div className="rounded-lg bg-card shadow-card">
        <div className="flex items-center gap-2 pr-4">
          <button type="button" aria-expanded={aberto} aria-controls={id} onClick={alternar}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg py-3 pl-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", ativo ? "bg-accent text-accent-foreground" : "bg-secondary text-muted-foreground")}><Icone aria-hidden="true" filled={ativo} className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="vx-titulo-item block">{nome}</span>
              <span className={cn("block text-sm", alerta ? "text-destructive" : "text-muted-foreground")}>{resumo}</span>
            </span>
            <ChevronDown aria-hidden="true" className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", aberto && "rotate-180")} />
          </button>
          {ligado && <Switch aria-label={nome} checked={ligado.valor} onCheckedChange={ligado.mudar} />}
        </div>
        {aberto && <div id={id} className="space-y-4 border-t border-border px-4 pb-4 pt-4">{corpo}</div>}
      </div>
    </li>
  );
}
