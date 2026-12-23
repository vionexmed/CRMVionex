import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Clock, Link2, RotateCcw, Send, X } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao";
import { SegmentedControl } from "@/components/layout/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIaLigada } from "@/hooks/queries/useIaLigada";
import { useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { chamarFuncao } from "@/lib/api/funcoes";
import { andar, canalDo, dispara, duracao, ESTADO_NOVO, nomeDoBotao, numaMensagemSo, vemDeComentario, type Config, type Entrada, type Ia, type Passo } from "@/lib/atendente";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";
import { ArquivoDaParte } from "./ArquivoDaParte";
import { GATILHO, nomeDoValor } from "./catalogo";
import { exemplosDe, momento, type Momento } from "./simulacao";

/** `onde`: fora do direct (o comentário, o story). */
type Fala = { quem: "cliente" | "atendente" | "nota"; texto: string; onde?: string; bloco?: string; botoes?: Passo["botoes"]; arquivo?: Passo["arquivo"]; link?: Passo["link"] };
/** `comecou`: alguma mensagem já disparou o fluxo. `escreveu`: a pessoa já mandou algo no direct (só comentar não conta). */
const INICIO = { comecou: false, falas: [] as Fala[], estado: ESTADO_NOVO, comEquipe: false, daIa: 0, espera: 0, escreveu: false };
const NOME = "Ana";
const O_QUE_FEZ = { tag: "Tag no contato", tarefa: "Tarefa criada", responsavel: "Responsável definido", negocio: "Negócio no funil", nome: "Nome do contato", email: "E-mail do contato" } as const;

const PEDIDO = {
  direct: "Escreva como se fosse um cliente.", comentario: "Comente como se fosse um cliente.", live: "Comente na live como se fosse um cliente.",
  story_resposta: "Responda ao story como se fosse um cliente.", story_mencao: "Marque o perfil no story, como um cliente faria.",
};

/**
 * Conversa de mentira com o fluxo que está no quadro, antes de salvar. Anda pelas mesmas regras do
 * servidor; só a parte da IA vai até lá. `aoAndar` acende no quadro os blocos por onde passou.
 */
export function Simulador({ config, nomes, aoAndar, fechar }: { config: Config; nomes: Record<string, string>; aoAndar: (trilha: string[]) => void; fechar: () => void }) {
  const { data: empresa } = useOrganizacao();
  const { data: servidor } = useEstadoDoAtendente();
  const temIa = useIaLigada();
  const [s, setS] = useState(INICIO);
  const [texto, setTexto] = useState("");
  const [quando, setQuando] = useState<Momento>("agora");
  const [segue, setSegue] = useState<"segue" | "nao">("segue");
  const [pensando, setPensando] = useState(false);
  const { gatilho } = config.fluxo, canal = canalDo(config.fluxo), { comecou } = s;
  const deFora = gatilho && gatilho.tipo !== "direct" ? GATILHO[gatilho.tipo].nome : undefined;
  const rodada = useRef(0);
  const conversa = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = conversa.current; if (el) el.scrollTop = el.scrollHeight; }, [s.falas.length, pensando]);
  useEffect(() => () => aoAndar([]), [aoAndar]);

  const recomecar = () => { rodada.current += 1; setS(INICIO); setPensando(false); aoAndar([]); };

  const seguir = async (entrada: Entrada) => {
    if (pensando || (entrada.tipo === "mensagem" && !entrada.texto.trim())) return;
    const esta = rodada.current;
    const texto = entrada.tipo === "mensagem" ? entrada.texto.trim() : "";
    const falas: Fala[] = [...s.falas, entrada.tipo === "mensagem" ? { quem: "cliente", texto, onde: comecou ? undefined : deFora } : { quem: "nota", texto: `Passaram ${duracao(s.espera)} sem resposta.` }];
    setTexto("");
    if (gatilho && !s.estado.bloco && entrada.tipo === "mensagem") {
      // O mesmo que o servidor pergunta antes de escolher o fluxo.
      const publicacao = gatilho.publicacoes[0]?.id ?? null;
      const motivo = !dispara(gatilho, { tipo: comecou ? "direct" : gatilho.tipo, texto, publicacao }) && (comecou ? "O fluxo já terminou. Isto vai para a equipe, ou para outro fluxo que responda." : "Este fluxo não começa: falta uma das palavras escolhidas.");
      if (motivo) { setS({ ...s, falas: [...falas, { quem: "nota", texto: motivo }] }); return; }
    }
    setS({ ...s, falas });
    setPensando(true);
    const ia: Ia | null = servidor?.chave && temIa ? {
      escolher: async (p) => (await chamarFuncao<{ caminho: string | null }>("atendente", { acao: "escolher", config, ...p })).caminho,
      conversar: ({ jaDisse, ...p }) => chamarFuncao("atendente", {
        acao: "conversar", config, nome: NOME, ja_disse: jaDisse, ...p,
        conversa: falas.filter((f) => f.quem !== "nota" && f.texto).map(({ quem, texto }) => ({ quem, texto })),
      }),
    } : null;
    const soComentou = vemDeComentario(gatilho) && !s.escreveu && (entrada.tipo === "prazo" || !comecou);
    const r = await andar(config, {
      agora: momento(config, quando), nome: soComentou ? "" : NOME, segue: soComentou ? null : segue === "segue", empresa: empresa?.nome ?? "", comEquipe: s.comEquipe, lead: true, primeira: !s.falas.length,
      automaticasHoje: s.falas.filter((f) => f.quem === "atendente").length, respostasDaIaHoje: s.daIa,
    }, s.estado, entrada, ia);
    if (rodada.current !== esta) return;
    // Quem só comentou recebe uma mensagem, e mais nada até responder: é o que o Instagram deixa.
    const ehMensagem = (p: Passo) => p.tipo === "texto" || p.tipo === "arquivo" || p.tipo === "espera";
    const passos = !soComentou ? r.passos : comecou ? r.passos.filter((p) => !ehMensagem(p)) : numaMensagemSo(r.passos);
    const barrou = soComentou && r.passos.some((p) => ehMensagem(p) && p.tipo !== "espera") && (comecou || r.passos.some((p) => p.tipo === "arquivo"));
    const novas = passos.map((p): Fala => (p.tipo === "publico" ? { quem: "atendente", texto: p.valor, onde: "Resposta pública" } : p.tipo === "texto" || p.tipo === "arquivo" ? { quem: "atendente", texto: p.valor, bloco: p.bloco, botoes: p.botoes, arquivo: p.arquivo, link: p.link } : p.tipo === "espera" ? { quem: "nota", texto: `Pausa de ${p.valor} s` } : { quem: "nota", texto: `${O_QUE_FEZ[p.tipo]}: ${nomeDoValor(p.tipo, p.valor, nomes)}` }));
    if (barrou) novas.push({ quem: "nota", texto: comecou ? "O Instagram não deixa mandar outra mensagem antes de a pessoa responder." : "O arquivo não vai: quem só comentou recebe uma mensagem de texto." });
    if (r.erroDaIa) novas.push({ quem: "nota", texto: `A IA não respondeu. ${mensagemErro(r.erroDaIa)}` });
    if (r.calado) novas.push({ quem: "nota", texto: r.calado });
    if (r.passar) novas.push({ quem: "nota", texto: ["A equipe assume a conversa.", r.resumo].filter(Boolean).join("\n") });
    else if (!r.calado && !r.estado.bloco) novas.push({ quem: "nota", texto: "O fluxo terminou." });
    if (r.trilha.length) aoAndar(r.trilha);
    setS({ comecou: true, falas: [...falas, ...novas], estado: r.estado, comEquipe: s.comEquipe || !!r.passar, daIa: s.daIa + r.falasDaIa, espera: r.esperaMin, escreveu: s.escreveu || (entrada.tipo === "mensagem" && !soComentou) });
    setPensando(false);
  };

  /** Só vale o botão da pergunta em que a conversa está: das outras ela já passou. */
  const ultimaPergunta = s.falas.map((f) => !!f.botoes && f.bloco === s.estado.bloco).lastIndexOf(true);
  return (
    <section aria-label="Testar o fluxo" className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-2">
        <h2 className="vx-titulo-item min-w-0 flex-1">Testar</h2>
        <BotaoDeIcone aria-label="Recomeçar a conversa" icone={<RotateCcw aria-hidden="true" />} disabled={!s.falas.length} onClick={recomecar} />
        <BotaoDeIcone aria-label="Fechar o teste" icone={<X aria-hidden="true" />} onClick={fechar} />
      </header>
      <div className="flex flex-wrap gap-2 border-b border-border px-4 py-2">
        <SegmentedControl rotuloGrupo="Horário do teste" compactoNoCelular={false} valor={quando} onChange={(q) => { setQuando(q); recomecar(); }}
          opcoes={[{ valor: "agora", rotulo: "Agora" }, { valor: "aberto", rotulo: "Aberto" }, { valor: "fechado", rotulo: "Fechado" }]} />
        {config.fluxo.blocos.some((b) => b.tipo === "condicao" && b.condicao === "segue") && (
          <SegmentedControl rotuloGrupo="Perfil" compactoNoCelular={false} valor={segue} onChange={(v) => setSegue(v)} opcoes={[{ valor: "segue", rotulo: "Segue" }, { valor: "nao", rotulo: "Não segue" }]} />
        )}
      </div>
      <div ref={conversa} role="log" aria-label="Conversa de teste" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {!s.falas.length && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Bot aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
            <p className="max-w-[15rem] text-sm text-muted-foreground">{PEDIDO[gatilho?.tipo ?? "direct"]} Nada é enviado de verdade.</p>
            <div className="flex flex-col items-center gap-2">{exemplosDe(gatilho).map((e) => <Button key={e} type="button" variant="outline" size="sm" onClick={() => void seguir({ tipo: "mensagem", texto: e })}>{e}</Button>)}</div>
          </div>
        )}
        {s.falas.map((f, i) => f.quem === "nota" ? <p key={i} className="mx-auto max-w-[18rem] whitespace-pre-wrap text-center text-xs text-muted-foreground">{f.texto}</p> : (
          <div key={i} className={cn("flex flex-col gap-1", f.quem === "cliente" ? "items-end" : "items-start")}>
            {f.onde && <span className="px-1 text-xs text-muted-foreground">{f.onde}</span>}
            <div className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm", f.quem === "cliente" ? "rounded-tr-sm bg-primary-fill text-primary-foreground" : "rounded-tl-sm border border-border bg-card", f.arquivo && "w-[88%]", f.arquivo?.tipo === "imagem" && "p-1.5")}>
              {f.arquivo && <ArquivoDaParte {...f.arquivo} tocar />}
              {f.texto && <span className={cn("block", f.arquivo && "mt-1 px-1")}>{f.botoes?.texto ?? (f.link ? f.link.texto : f.texto)}</span>}
              {f.link && <a href={f.link.url} target="_blank" rel="noreferrer noopener" className={cn("flex items-center justify-center gap-1.5 font-medium text-primary", f.link.texto && "mt-2 border-t border-border pt-2")}><Link2 aria-hidden="true" className="h-4 w-4" />{f.link.nome}</a>}
            </div>
            {f.botoes && f.botoes.nomes.length > 0 && (
              <div role="group" aria-label="Botões da pergunta" className="flex w-[88%] flex-col gap-1">
                {f.botoes.nomes.map((n) => { const nome = nomeDoBotao(n, f.botoes!.nomes.length, canal); return <Button key={n} type="button" variant="outline" size="sm" className="w-full text-primary" disabled={pensando || i !== ultimaPergunta} onClick={() => void seguir({ tipo: "mensagem", texto: nome })}>{nome}</Button>; })}
              </div>
            )}
          </div>
        ))}
        {pensando && <p role="status" className="text-xs text-muted-foreground">Escrevendo…</p>}
        {s.espera > 0 && !pensando && <Button type="button" variant="outline" size="sm" className="mx-auto flex" onClick={() => void seguir({ tipo: "prazo" })}><Clock aria-hidden="true" />Pular {duracao(s.espera)} sem resposta</Button>}
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void seguir({ tipo: "mensagem", texto }); }} className="flex gap-2 border-t border-border p-3">
        <Input aria-label="Mensagem do cliente" value={texto} maxLength={1000} placeholder={!comecou && vemDeComentario(gatilho) ? "Comentário do cliente" : "Mensagem do cliente"} onChange={(e) => setTexto(e.target.value)} />
        <Button type="submit" size="icon" aria-label="Enviar no teste" disabled={!texto.trim() || pensando}><Send aria-hidden="true" /></Button>
      </form>
    </section>
  );
}
