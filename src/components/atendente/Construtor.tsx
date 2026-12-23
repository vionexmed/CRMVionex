import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useReactFlow } from "@xyflow/react";
import { LayoutGrid, LayoutList, Play, Plus, RotateCcw, Settings2, TriangleAlert } from "@/components/icones";
import { AbasSegmentadas, BotaoDeIcone } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { useIaNoPlano } from "@/hooks/queries/useIaLigada";
import { useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useMembers } from "@/hooks/queries/useMembers";
import { usePipelines, usePipelineStages } from "@/hooks/queries/usePipelines";
import { useAcao } from "@/hooks/useAcao";
import { alturaDe, LARGURA, lerConfig, organizar, problemas, type Config, type Fluxo, type TipoDeBloco } from "@/lib/atendente";
import { pluralizar } from "@/lib/formato";
import { guardarRascunho, lerRascunho } from "@/lib/rascunhos";
import { EditorDaIa, EditorDaEquipe, EditorDoHorario } from "./ajustes";
import { ARRASTADO, CATALOGO, DA_PALETA, type ModeloDeFluxo } from "./catalogo";
import { EditorDoBloco } from "./EditorDoBloco";
import { ModelosDeFluxo } from "./ModelosDeFluxo";
import { acrescentar, aoLado, duplicar, lugarVago, novoId, saidaLivre } from "./operacoes";
import { Quadro } from "./Quadro";
import { Simulador } from "./Simulador";
import { useHistorico } from "./useHistorico";

type Ajuste = "horario" | "ia" | "equipe";

/**
 * O quadro com a barra, a paleta, o painel do bloco e o teste: o mesmo para os dois canais. Quem usa diz o
 * que está gravado (`salva`) e como gravar. Precisa estar dentro de `ReactFlowProvider`.
 */
export function Construtor({ salva, rascunho, modelos: prontos, ligado, salvando, gravar: gravarDeFato, antes, situacao, recados = [] }: {
  salva: Config;
  /** A chave do que foi desenhado e ainda não foi salvo. */
  rascunho: string;
  modelos: readonly ModeloDeFluxo[]; ligado: boolean; salvando: boolean;
  gravar: (ligado: boolean, config: Config) => Promise<unknown>;
  /** No começo da barra: voltar e o nome do fluxo. */
  antes?: ReactNode; situacao?: ReactNode; recados?: ReactNode[];
}) {
  const { data: estado } = useEstadoDoAtendente();
  const semIa = useIaNoPlano() === false;
  const { data: membros } = useMembers();
  const { data: funis } = usePipelines();
  const { data: colunas } = usePipelineStages();
  const { getViewport, setCenter, setViewport } = useReactFlow();
  const agir = useAcao();
  const rotulo = useId();
  const area = useRef<HTMLDivElement>(null);
  /** Guardado: ir buscar um preço em Produtos e voltar não pode apagar o que foi desenhado. */
  const { valor: c, mudar: mudarTudo, desfazer, refazer, podeDesfazer, podeRefazer } = useHistorico<Config>(() => { const r = lerRascunho<unknown>(rascunho, null); return r ? lerConfig(r) : salva; });
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [testando, setTestando] = useState(false);
  const [trilha, setTrilha] = useState<string[]>([]);
  const [ajuste, setAjuste] = useState<Ajuste | null>(null);
  const [modelos, setModelos] = useState(false);

  const fluxoAtual = useRef(c.fluxo);
  fluxoAtual.current = c.fluxo;

  const mudou = useMemo(() => JSON.stringify(c) !== JSON.stringify(salva), [c, salva]);
  useEffect(() => { const t = setTimeout(() => guardarRascunho(rascunho, mudou ? c : null), 300); return () => clearTimeout(t); }, [rascunho, mudou, c]);

  const mudar = useCallback((fn: (f: Fluxo) => Fluxo, chave?: string) => mudarTudo((x) => { const fluxo = fn(x.fluxo); return fluxo === x.fluxo ? x : { ...x, fluxo }; }, chave), [mudarTudo]);
  const mudarConfig = (m: Partial<Config>, chave = "") => mudarTudo((x) => ({ ...x, ...m }), chave);
  const parte = <K extends "ia" | "equipe">(k: K) => ({ v: c[k], mudar: (m: Partial<Config[K]>) => mudarTudo((x) => ({ ...x, [k]: { ...x[k], ...m } }), `${k}:${Object.keys(m).join()}`) });

  /** Com um funil só, o nome dele não ajuda ninguém. */
  const etapas = useMemo(() => (funis ?? []).flatMap((p) => (colunas ?? []).filter((e) => e.pipeline_id === p.id).sort((a, b) => a.order - b.order).map((e) => [e.id, funis!.length > 1 ? `${p.name}: ${e.name}` : e.name] as const)), [funis, colunas]);
  const nomes = useMemo(() => Object.fromEntries([...(membros ?? []).map((m) => [m.id, m.name || m.email || "Sem nome"] as const), ...etapas]), [membros, etapas]);
  const faltas = useMemo(() => problemas(c, semIa ? "sem_plano" : estado === undefined || !!estado?.chave), [c, estado, semIa]);
  const avisos = useMemo(() => new Map(faltas.map((f) => [f.bloco, f.texto])), [faltas]);
  const bloqueio = faltas.find((f) => f.bloqueia);

  const gravar = (proximo: boolean, textos: { ok: string; erro: string }) => agir(() => gravarDeFato(proximo, c), textos);
  /** Do começo, num tamanho que se lê. O fluxo inteiro fica a um clique, no botão do quadro. */
  const verDoComeco = (fluxo: Fluxo, duration = 250) => {
    const r = area.current?.getBoundingClientRect(), i = fluxo.blocos.find((b) => b.tipo === "inicio");
    if (!r || !i) return;
    const largura = Math.max(...fluxo.blocos.map((b) => b.x + LARGURA)) - i.x, alto = Math.min(...fluxo.blocos.map((b) => b.y)), baixo = Math.max(...fluxo.blocos.map((b) => b.y + alturaDe(b)));
    const zoom = Math.min(1, Math.max(0.75, Math.min((r.width - 64) / largura, (r.height - 64) / (baixo - alto))));
    void setViewport({ x: 32 - i.x * zoom, y: r.height / 2 - ((alto + baixo) / 2) * zoom, zoom }, { duration });
  };
  /** O teste acende o caminho; o quadro acompanha. */
  const aoAndar = useCallback((nova: string[]) => {
    setTrilha(nova);
    const b = fluxoAtual.current.blocos.find((x) => x.id === nova[nova.length - 1]);
    if (b) void setCenter(b.x + LARGURA / 2, b.y + alturaDe(b) / 2, { zoom: Math.max(getViewport().zoom, 0.75), duration: 300 });
  }, [getViewport, setCenter]);
  const irPara = (id: string) => {
    const b = c.fluxo.blocos.find((x) => x.id === id);
    if (!b) return;
    setTestando(false); setEscolhido(id);
    void setCenter(b.x + LARGURA / 2, b.y + alturaDe(b) / 2, { zoom: Math.max(getViewport().zoom, 0.8), duration: 250 });
  };
  /** Da paleta, sem arrastar: entra depois do bloco escolhido, já ligado; sem nenhum, no meio do quadro. */
  const acrescentarBloco = (tipo: TipoDeBloco) => {
    const id = novoId();
    const de = c.fluxo.blocos.find((b) => b.id === escolhido);
    const saida = de ? saidaLivre(c.fluxo, de.id) : null;
    const { x, y, zoom } = getViewport(), r = area.current?.getBoundingClientRect();
    const meio = { x: ((r?.width ?? 600) / 2 - x) / zoom - LARGURA / 2, y: ((r?.height ?? 400) / 2 - y) / zoom - 60 };
    const em = de ? aoLado(c.fluxo, de.id) : lugarVago(c.fluxo, meio);
    mudar((f) => acrescentar(f, tipo, id, em, de && saida ? { bloco: de.id, saida } : undefined));
    setTestando(false); setEscolhido(id);
    if (de) requestAnimationFrame(() => void setCenter(em.x + LARGURA / 2, em.y + 80, { zoom, duration: 250 }));
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const letra = e.key.toLowerCase();
      if (!(e.metaKey || e.ctrlKey) || (letra !== "z" && letra !== "d") || (e.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
      if (letra === "d" && (!escolhido || escolhido === "inicio")) return;
      e.preventDefault();
      if (letra === "d") { const novo = novoId(); mudar((f) => duplicar(f, escolhido!, novo)); setEscolhido(novo); return; }
      if (e.shiftKey) refazer(); else desfazer();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [desfazer, refazer, mudar, escolhido]);

  const existe = escolhido !== null && c.fluxo.blocos.some((b) => b.id === escolhido);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="toolbar" data-fiel aria-label="Fluxo automático" className="nokey flex min-h-14 shrink-0 items-center gap-2 overflow-x-auto border-b border-border bg-card px-4 py-2 md:px-5">
        {antes}
        <Switch aria-labelledby={rotulo} checked={ligado} disabled={salvando || (!ligado && !!bloqueio)}
          onCheckedChange={(v) => void gravar(v, { ok: `Fluxo automático ${v ? "ligado" : "desligado"}`, erro: "Não deu para mudar o fluxo automático" })} />
        <p data-traco className="mr-auto shrink-0 whitespace-nowrap text-sm">
          <span id={rotulo} className="font-semibold">{ligado ? "Ligado" : "Desligado"}</span>
          {situacao && <span className="ml-2 text-muted-foreground max-[1400px]:hidden">{situacao}</span>}
        </p>
        {faltas.length > 0 && (
          <Popover>
            <PopoverTrigger asChild><Button variant="ghost" className="shrink-0"><TriangleAlert aria-hidden="true" className="text-warning" />{faltas.length}<span className="max-sm:sr-only">{pluralizar(faltas.length, "aviso")}</span></Button></PopoverTrigger>
            <PopoverContent align="end" className="max-h-80 w-80 overflow-y-auto p-1">
              <ul>{faltas.map((f, i) => {
                const b = c.fluxo.blocos.find((x) => x.id === f.bloco)!;
                return <li key={i}><button type="button" onClick={() => irPara(f.bloco)} className="w-full rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"><span className="font-semibold">{b.titulo.trim() || CATALOGO[b.tipo].nome}</span><span className="block text-muted-foreground">{f.texto}</span></button></li>;
              })}</ul>
            </PopoverContent>
          </Popover>
        )}
        <div className="flex shrink-0 items-center gap-1 max-md:hidden">
          <BotaoDeIcone aria-label="Desfazer" icone={<RotateCcw aria-hidden="true" />} disabled={!podeDesfazer} onClick={desfazer} />
          <BotaoDeIcone aria-label="Refazer" icone={<RotateCcw aria-hidden="true" className="-scale-x-100" />} disabled={!podeRefazer} onClick={refazer} />
          <BotaoDeIcone aria-label="Organizar os blocos" icone={<LayoutGrid aria-hidden="true" />} onClick={() => { mudar(organizar); verDoComeco(organizar(c.fluxo)); }} />
        </div>
        <Button variant="outline" className="shrink-0" onClick={() => setModelos(true)}><LayoutList aria-hidden="true" /><span className="max-sm:sr-only">Modelos</span></Button>
        <Button variant="outline" className="shrink-0" onClick={() => setAjuste("horario")}><Settings2 aria-hidden="true" /><span className="max-sm:sr-only">Ajustes</span></Button>
        <Button variant="outline" className="shrink-0" aria-pressed={testando} onClick={() => { setEscolhido(null); setTestando((t) => !t); }}><Play aria-hidden="true" /><span className="max-sm:sr-only">Testar</span></Button>
        <Button className="shrink-0" disabled={!mudou || salvando} onClick={() => void gravar(ligado, { ok: "Fluxo salvo", erro: "Não deu para salvar o fluxo" })}>Salvar</Button>
      </div>
      {recados.some(Boolean) && <div className="space-y-2 border-b border-border bg-card px-4 py-2 md:px-5">{recados}</div>}

      <div className="relative flex min-h-0 flex-1">
        <aside data-fiel aria-label="Blocos" className="w-52 shrink-0 overflow-y-auto border-r border-border bg-card p-3 max-lg:hidden">
          <p className="mb-2 px-1 text-xs text-muted-foreground">Arraste para o quadro</p>
          <ul className="space-y-1.5">
            {DA_PALETA.map((t) => {
              const { icone: Icone, nome, cor, descricao } = CATALOGO[t];
              return (
                <li key={t}>
                  <button type="button" draggable title={descricao} onClick={() => acrescentarBloco(t)}
                    onDragStart={(e) => { e.dataTransfer.setData(ARRASTADO, t); e.dataTransfer.effectAllowed = "move"; }}
                    className="flex w-full cursor-grab items-center gap-2.5 rounded-lg border border-border bg-card p-2 text-left text-sm font-medium outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${cor}`}><Icone aria-hidden="true" filled className="h-4 w-4" /></span>
                    {nome}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
        <div ref={area} className="relative min-w-0 flex-1">
          <Quadro fluxo={c.fluxo} mudar={mudar} escolhido={escolhido} escolher={(id) => { setEscolhido(id); if (id) setTestando(false); }} avisos={avisos} trilha={trilha} nomes={nomes} aoAbrir={() => verDoComeco(c.fluxo, 0)} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button className="absolute bottom-4 right-4 shadow-pop lg:hidden"><Plus aria-hidden="true" />Bloco</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">{DA_PALETA.map((t) => { const { icone: Icone, nome } = CATALOGO[t]; return <DropdownMenuItem key={t} onSelect={() => acrescentarBloco(t)}><Icone aria-hidden="true" />{nome}</DropdownMenuItem>; })}</DropdownMenuContent>
          </DropdownMenu>
        </div>
        {(testando || existe) && (
          <div className="nokey flex w-[22rem] shrink-0 flex-col border-l border-border bg-card max-xl:absolute max-xl:inset-y-0 max-xl:right-0 max-xl:z-10 max-xl:shadow-pop max-sm:w-full max-sm:border-l-0">
            {testando
              ? <Simulador key={c.fluxo.gatilho?.tipo} config={c} nomes={nomes} aoAndar={aoAndar} fechar={() => setTestando(false)} />
              : <EditorDoBloco key={escolhido} config={c} id={escolhido!} etapas={etapas} mudar={mudar} mudarConfig={mudarConfig} fechar={() => setEscolhido(null)} escolher={setEscolhido} abrirAjustes={setAjuste} />}
          </div>
        )}
      </div>

      <Sheet open={ajuste !== null} onOpenChange={(x) => { if (!x) setAjuste(null); }}>
        <SheetContent className="sm:max-w-xl">
          <SheetTitle className="vx-titulo-painel">Ajustes do fluxo</SheetTitle>
          <SheetDescription className={c.fluxo.gatilho ? "text-sm text-muted-foreground" : "sr-only"}>{c.fluxo.gatilho ? "Valem para todos os fluxos, também no WhatsApp." : "Horário da empresa, o que a IA sabe e quem recebe a conversa."}</SheetDescription>
          <AbasSegmentadas rotulo="Ajustes do fluxo" valor={ajuste ?? "horario"} onChange={(v) => setAjuste(v as Ajuste)}
            abas={[{ valor: "horario", rotulo: "Horário" }, { valor: "ia", rotulo: "IA e empresa" }, { valor: "equipe", rotulo: "Equipe" }]} />
          <div className="space-y-4">
            {ajuste === "horario" && <EditorDoHorario v={c} mudar={(m) => mudarConfig(m, "horario")} />}
            {ajuste === "ia" && <EditorDaIa {...parte("ia")} />}
            {ajuste === "equipe" && <EditorDaEquipe {...parte("equipe")} />}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={modelos} onOpenChange={setModelos}>
        <DialogContent>
          <DialogHeader><DialogTitle>Começar por um modelo</DialogTitle><DialogDescription>Ele troca o que está no quadro. Dá para desfazer.</DialogDescription></DialogHeader>
          <ModelosDeFluxo modelos={prontos} escolher={(m) => { mudar(() => m.fluxo); setEscolhido(null); setTestando(false); setModelos(false); verDoComeco(m.fluxo); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
