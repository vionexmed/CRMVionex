import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  Background, BaseEdge, Controls, EdgeLabelRenderer, getBezierPath, Handle, Position, ReactFlow, useNodesState, useReactFlow,
  type Connection, type Edge, type EdgeProps, type FinalConnectionState, type Node, type NodeChange, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import { Plus, TriangleAlert, X } from "@/components/icones";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LARGURA, nomeDoLink, saidasDe, temConteudo, type Bloco, type Fluxo, type Gatilho, type TipoDeBloco } from "@/lib/atendente";
import { cn } from "@/lib/utils";
import { ARRASTADO, CATALOGO, DA_PALETA, GATILHO, resumoDoBloco, TIPOS_DE_PARTE } from "./catalogo";
import { ArquivoDaParte } from "./ArquivoDaParte";
import { acrescentar, aoLado, ligar, novoId, remover } from "./operacoes";

type NoDoBloco = Node<{ bloco: Bloco }, "bloco">;
type Contexto = { avisos: Map<string, string>; trilha: readonly string[]; nomes: Record<string, string>; gatilho?: Gatilho; ligadas: Set<string>; soltar: (de: string, saida: string) => void; proximo: (de: string, saida: string, botao: HTMLElement) => void };
const DoQuadro = createContext<Contexto | null>(null);
const useDoQuadro = () => useContext(DoQuadro)!;

const PONTO = "!h-3 !w-3 !min-w-0 !rounded-full !border-2 !border-card after:absolute after:-inset-3 after:content-['']";

const BALAO = "whitespace-pre-line break-words rounded-lg bg-secondary px-2.5 py-2";

/** O que a pessoa recebe, em miniatura. */
function Conteudo({ bloco, resumo }: { bloco: Bloco; resumo: string }) {
  // O link aparece mesmo sem endereço: o aviso do bloco diz o que falta.
  const partes = bloco.partes.filter((p) => temConteudo(p) || p.tipo === "link");
  const pergunta = bloco.tipo === "pergunta";
  const vazio = pergunta ? !resumo : bloco.tipo === "mensagem" ? !partes.length : !resumo;
  return (
    <div className="space-y-1.5 px-3 pb-3">
      {partes.map((p) => {
        if (p.tipo === "texto") return <p key={p.id} className={cn(BALAO, "line-clamp-4")}>{p.texto.trim()}</p>;
        const Icone = TIPOS_DE_PARTE[p.tipo].icone;
        if (p.tipo === "link") return (
          <div key={p.id} className={BALAO}>
            {p.texto.trim() && <p className="line-clamp-3">{p.texto.trim()}</p>}
            <p className={cn("flex items-center justify-center gap-1.5 font-medium text-primary", p.texto.trim() && "mt-1.5 border-t border-border pt-1.5")}><Icone aria-hidden="true" className="h-4 w-4 shrink-0" /><span className="truncate">{nomeDoLink(p)}</span></p>
          </div>
        );
        if (p.tipo === "espera") return <p key={p.id} className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground"><Icone aria-hidden="true" className="h-3.5 w-3.5" />Pausa de {p.segundos} s</p>;
        return (
          <div key={p.id} className={cn(BALAO, p.tipo === "imagem" && "p-1.5")}>
            <ArquivoDaParte tipo={p.tipo} caminho={p.caminho} nome={p.nome} />
            {p.texto.trim() && <p className="mt-1 line-clamp-2 px-1">{p.texto.trim()}</p>}
          </div>
        );
      })}
      {vazio ? <p className="text-muted-foreground">Clique para escrever</p>
        : bloco.tipo !== "mensagem" && <p className={cn("line-clamp-4 whitespace-pre-line break-words", pergunta && BALAO)}>{resumo}</p>}
    </div>
  );
}

/** O começo de um fluxo do Instagram: com o que dispara e o que responde em público. */
function Comeco({ gatilho: g, resumo }: { gatilho: Gatilho; resumo: string }) {
  const publicas = g.tipo === "comentario" ? g.respostas.filter((r) => r.trim()) : [];
  return (
    <div className="space-y-1.5 px-3 pb-3">
      <p className="line-clamp-3 break-words">{resumo}</p>
      {publicas.length > 0 && <div className={BALAO}>
        <p className="text-xs text-muted-foreground">Em público{publicas.length > 1 && `, 1 de ${publicas.length}`}</p>
        <p className="line-clamp-2">{publicas[0].trim()}</p>
      </div>}
    </div>
  );
}

const BlocoNoQuadro = memo(function BlocoNoQuadro({ id, data: { bloco }, selected }: NodeProps<NoDoBloco>) {
  const { avisos, trilha, nomes, gatilho: doFluxo, ligadas, proximo } = useDoQuadro();
  const gatilho = bloco.tipo === "inicio" ? doFluxo : undefined;
  const { icone: Icone, nome, cor } = gatilho ? GATILHO[gatilho.tipo] : CATALOGO[bloco.tipo];
  const aviso = avisos.get(id), resumo = resumoDoBloco(bloco, nomes, gatilho), saidas = saidasDe(bloco);
  const unica = saidas.length === 1 && !saidas[0].nome;
  const passou = trilha.includes(id), aqui = trilha[trilha.length - 1] === id;
  /** A bolinha se arrasta até outro bloco. Solta, ganha um "+", que cria o próximo já ligado. */
  const ponto = (saida: string, rotulo: string) => {
    const ligada = ligadas.has(`${id}:${saida}`);
    return <>
      <Handle type="source" position={Position.Right} id={saida} className={cn(PONTO, ligada ? "!bg-primary" : "!bg-muted-foreground")} />
      {!ligada && <button type="button" aria-label={rotulo ? `Próximo bloco de “${rotulo}”` : `Próximo bloco depois de ${bloco.titulo.trim() || nome}`} onClick={(e) => { e.stopPropagation(); proximo(id, saida, e.currentTarget); }}
        className="nodrag nopan absolute left-full top-1/2 ml-4 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-muted-foreground shadow-card outline-none transition-colors hover:border-primary hover:bg-primary-fill hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring">
        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
      </button>}
    </>;
  };
  const botao = (saida: string) => bloco.tipo === "pergunta" && bloco.opcoes && bloco.caminhos.some((c) => c.id === saida);
  return (
    <div style={{ width: LARGURA }} className={cn("relative rounded-lg border bg-card text-sm shadow-card transition-shadow",
      selected ? "border-primary ring-2 ring-primary" : passou ? "border-primary" : "border-border", aqui && !selected && "ring-2 ring-primary/40")}>
      {bloco.tipo !== "inicio" && <Handle type="target" position={Position.Left} className={cn(PONTO, "!top-7 !bg-muted-foreground")} />}
      <div className="flex items-center gap-2.5 p-3 pb-2">
        <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-md", cor)}><Icone aria-hidden="true" filled className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1 truncate font-semibold">{bloco.titulo.trim() || nome}</span>
        {aviso && <span title={aviso}><TriangleAlert aria-label={aviso} className="h-4 w-4 text-warning" /></span>}
      </div>
      {gatilho ? <Comeco gatilho={gatilho} resumo={resumo} /> : <Conteudo bloco={bloco} resumo={resumo} />}
      {unica ? ponto(saidas[0].id, "") : saidas.length > 0 && (
        <ul className="border-t border-border py-1">
          {saidas.map((s) => (
            <li key={s.id} className="relative flex h-8 items-center justify-end pl-3 pr-4">
              <span className={cn("truncate text-right", botao(s.id) ? "w-full rounded-md border border-border py-0.5 text-center font-medium text-primary" : bloco.caminhos.some((c) => c.id === s.id) || bloco.tipo === "condicao" ? "font-medium" : "text-muted-foreground")}>{s.nome}</span>
              {ponto(s.id, s.nome)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

function Seta({ id, source, sourceHandleId, selected, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps) {
  const { soltar } = useDoQuadro();
  const [caminho, x, y] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const viva = selected || !!data?.passou;
  return (
    <>
      <BaseEdge id={id} path={caminho} interactionWidth={24} style={{ stroke: viva ? "hsl(var(--primary))" : "hsl(var(--muted-foreground) / 0.55)", strokeWidth: viva ? 2.5 : 1.75 }} />
      {selected && (
        <EdgeLabelRenderer>
          <button type="button" aria-label="Tirar esta seta" onClick={() => soltar(source, sourceHandleId ?? "seguir")} style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
            className="nodrag nopan pointer-events-auto absolute grid h-8 w-8 place-items-center rounded-full border border-border bg-card shadow-card outline-none hover:bg-destructive hover:text-destructive-foreground focus-visible:ring-2 focus-visible:ring-ring">
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

const NOS = { bloco: BlocoNoQuadro }, SETAS = { seta: Seta };
const ROTULOS = {
  "controls.ariaLabel": "Zoom do quadro", "controls.zoomIn.ariaLabel": "Aproximar", "controls.zoomOut.ariaLabel": "Afastar", "controls.fitView.ariaLabel": "Ver o fluxo inteiro",
  "node.a11yDescription.default": "Enter abre o bloco. Delete apaga.", "node.a11yDescription.keyboardDisabled": "Enter abre o bloco. As setas movem. Delete apaga.",
  "edge.a11yDescription.default": "Enter escolhe a seta. Delete apaga.",
};

/** O quadro: arrastar blocos, puxar setas de uma saída até outro bloco, soltar uma seta no vazio para criar o próximo. */
export function Quadro({ fluxo, mudar, escolhido, escolher, avisos, trilha, nomes, aoAbrir }: {
  fluxo: Fluxo; mudar: (fn: (f: Fluxo) => Fluxo, chave?: string) => void; escolhido: string | null; escolher: (id: string | null) => void;
  avisos: Map<string, string>; trilha: readonly string[]; nomes: Record<string, string>; aoAbrir: () => void;
}) {
  const { screenToFlowPosition, getViewport, setViewport } = useReactFlow();

  const caixa = useRef<HTMLDivElement>(null);
  const [nos, setNos, aoMudarNos] = useNodesState<NoDoBloco>([]);
  const [seta, setSeta] = useState<string | null>(null);
  /** Onde a seta foi solta no vazio: ali se escolhe o próximo bloco. */
  const [solta, setSolta] = useState<{ de: string; saida: string; x: number; y: number; em: { x: number; y: number } } | null>(null);

  useEffect(() => {
    // O que o quadro mediu de cada bloco se mantém: sem isso ele pisca a cada letra digitada.
    setNos((antes) => {
      const porId = new Map(antes.map((n) => [n.id, n]));
      return fluxo.blocos.map((b): NoDoBloco => ({ ...porId.get(b.id), id: b.id, type: "bloco", position: { x: b.x, y: b.y }, data: { bloco: b }, selected: b.id === escolhido, deletable: b.id !== "inicio" }));
    });
  }, [fluxo.blocos, escolhido, setNos]);

  const setas = useMemo(() => fluxo.ligacoes.map((l): Edge => {
    const id = `${l.de}:${l.saida}`, i = trilha.indexOf(l.de);
    return { id, type: "seta", source: l.de, sourceHandle: l.saida, target: l.para, selected: seta === id, data: { passou: i >= 0 && trilha[i + 1] === l.para } };
  }), [fluxo.ligacoes, seta, trilha]);

  const soltar = useCallback((de: string, saida: string) => { setSeta(null); mudar((f) => ligar(f, de, saida, null)); }, [mudar]);
  const atual = useRef(fluxo);
  atual.current = fluxo;
  const proximo = useCallback((de: string, saida: string, botao: HTMLElement) => {
    const r = caixa.current?.getBoundingClientRect(), b = botao.getBoundingClientRect();
    if (r) setSolta({ de, saida, x: b.right - r.left, y: b.top - r.top, em: aoLado(atual.current, de) });
  }, []);
  const contexto = useMemo(() => ({ proximo, avisos, trilha, nomes, gatilho: fluxo.gatilho, ligadas: new Set(fluxo.ligacoes.map((l) => `${l.de}:${l.saida}`)), soltar }), [avisos, trilha, nomes, fluxo.gatilho, fluxo.ligacoes, soltar, proximo]);

  /** Enquanto arrasta, só o quadro sabe. Ao soltar (ou mover pelas setas do teclado), o fluxo guarda. */
  const aoMexer = (mudancas: NodeChange<NoDoBloco>[]) => {
    aoMudarNos(mudancas);
    const para = new Map(mudancas.flatMap((m) => (m.type === "position" && !m.dragging && m.position ? [[m.id, { x: Math.round(m.position.x), y: Math.round(m.position.y) }] as const] : [])));
    if (!para.size) return;
    mudar((f) => (f.blocos.every((b) => { const p = para.get(b.id); return !p || (p.x === b.x && p.y === b.y); }) ? f : { ...f, blocos: f.blocos.map((b) => ({ ...b, ...para.get(b.id) })) }), `mover:${[...para.keys()].join()}`);
  };

  /** A seta chega no alto do bloco, e não no canto. */
  const solto = (p: { x: number; y: number }) => ({ x: p.x, y: p.y - 28 });
  const aoSoltarSeta = (e: MouseEvent | TouchEvent, c: FinalConnectionState) => {
    if (c.isValid || c.toNode || !c.fromNode || c.fromHandle?.type !== "source" || !caixa.current) return;
    const { clientX, clientY } = "changedTouches" in e ? e.changedTouches[0] : e;
    const r = caixa.current.getBoundingClientRect();
    setSolta({ de: c.fromNode.id, saida: c.fromHandle.id ?? "seguir", x: clientX - r.left, y: clientY - r.top, em: solto(screenToFlowPosition({ x: clientX, y: clientY })) });
  };
  const criar = (tipo: TipoDeBloco, em: { x: number; y: number }, de?: { bloco: string; saida: string }) => {
    const id = novoId();
    mudar((f) => acrescentar(f, tipo, id, em, de));
    escolher(id);
    // Depois que o painel abriu e estreitou o quadro: anda só o que falta para o bloco novo caber.
    setTimeout(() => {
      const r = caixa.current?.getBoundingClientRect();
      if (!r) return;
      const v = getViewport(), falta = (ate: number, cabe: number) => Math.min(0, cabe - 40 - ate);
      const dx = falta((em.x + LARGURA) * v.zoom + v.x, r.width), dy = falta((em.y + 200) * v.zoom + v.y, r.height);
      if (dx || dy) void setViewport({ ...v, x: v.x + dx, y: v.y + dy }, { duration: 250 });
    }, 80);
  };
  const aoLargar = (e: DragEvent) => {
    const tipo = DA_PALETA.find((t) => t === e.dataTransfer.getData(ARRASTADO));
    if (!tipo) return;
    e.preventDefault();
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    criar(tipo, { x: p.x - LARGURA / 2, y: p.y - 28 });
  };

  return (
    <DoQuadro.Provider value={contexto}>
      <div ref={caixa} className="absolute inset-0 bg-background [--xy-attribution-background-color:transparent] [&_.react-flow\_\_attribution_a]:!text-muted-foreground" onDragOver={(e) => { if (e.dataTransfer.types.includes(ARRASTADO)) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; } }} onDrop={aoLargar}>
        <ReactFlow
          nodes={nos} edges={setas} nodeTypes={NOS} edgeTypes={SETAS} onNodesChange={aoMexer} ariaLabelConfig={ROTULOS}
          onInit={aoAbrir} fitViewOptions={{ maxZoom: 1, padding: 0.12 }} minZoom={0.2} maxZoom={1.6} connectionRadius={32} deleteKeyCode={["Delete", "Backspace"]} zoomOnDoubleClick={false}
          connectionLineStyle={{ stroke: "hsl(var(--primary))", strokeWidth: 2 }}
          onNodeClick={(_e, n) => { setSeta(null); escolher(n.id); }}
          onNodeDragStart={(_e, n) => { setSeta(null); escolher(n.id); }}
          onNodesDelete={(ns) => { mudar((f) => remover(f, ns.map((n) => n.id))); escolher(null); }}
          onEdgesDelete={(es) => mudar((f) => es.reduce((x, s) => ligar(x, s.source, s.sourceHandle ?? "seguir", null), f))}
          onEdgeClick={(_e, s) => { setSeta(s.id); escolher(null); }}
          onPaneClick={() => { setSeta(null); escolher(null); }}
          isValidConnection={(c) => c.source !== c.target && c.target !== "inicio"}
          onConnect={(c: Connection) => mudar((f) => ligar(f, c.source, c.sourceHandle ?? "seguir", c.target))}
          onConnectEnd={aoSoltarSeta}
        >
          <Background gap={20} size={1.5} color="hsl(var(--border))" />
          <Controls showInteractive={false} className="!m-4 !shadow-none [&>button]:!h-9 [&>button]:!w-9 [&>button]:!border [&>button]:!border-border [&>button]:!bg-card [&>button]:!fill-foreground hover:[&>button]:!bg-secondary" />
        </ReactFlow>
        <DropdownMenu open={!!solta} onOpenChange={(x) => { if (!x) setSolta(null); }}>
          <DropdownMenuTrigger tabIndex={-1} aria-label="Próximo bloco" className="pointer-events-none absolute h-0 w-0" style={{ left: solta?.x ?? 0, top: solta?.y ?? 0 }} />
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Próximo bloco</DropdownMenuLabel>
            {DA_PALETA.map((t) => {
              const { icone: Icone, nome } = CATALOGO[t];
              return <DropdownMenuItem key={t} onSelect={() => { if (solta) criar(t, solta.em, { bloco: solta.de, saida: solta.saida }); }}><Icone aria-hidden="true" />{nome}</DropdownMenuItem>;
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </DoQuadro.Provider>
  );
}
