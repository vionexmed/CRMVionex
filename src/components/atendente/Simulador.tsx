import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, Clock, RotateCcw, Send, X } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao";
import { SegmentedControl } from "@/components/layout/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { chamarFuncao } from "@/lib/api/funcoes";
import { andar, duracao, ESTADO_NOVO, nomeDoBotao, type Config, type Entrada, type Ia, type Passo } from "@/lib/atendente";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";
import { ArquivoDaParte } from "./ArquivoDaParte";
import { momento, type Momento } from "./simulacao";

type Fala = { quem: "cliente" | "atendente" | "nota"; texto: string; bloco?: string; botoes?: Passo["botoes"]; arquivo?: Passo["arquivo"] };
const INICIO = { falas: [] as Fala[], estado: ESTADO_NOVO, comEquipe: false, daIa: 0, espera: 0 };
const NOME = "Ana";
const EXEMPLOS = ["Oi, bom dia", "Quanto custa?", "Quero falar com uma pessoa"];
const O_QUE_FEZ = { tag: "Tag no contato", tarefa: "Tarefa criada", responsavel: "Responsável definido", nome: "Nome do contato", email: "E-mail do contato" } as const;

/**
 * Conversa de mentira com o fluxo que está no quadro, antes de salvar. Anda pelas mesmas regras do
 * servidor; só a parte da IA vai até lá. `aoAndar` acende no quadro os blocos por onde passou.
 */
export function Simulador({ config, pessoas, aoAndar, fechar }: { config: Config; pessoas: Record<string, string>; aoAndar: (trilha: string[]) => void; fechar: () => void }) {
  const { data: empresa } = useOrganizacao();
  const { data: servidor } = useEstadoDoAtendente();
  const [s, setS] = useState(INICIO);
  const [texto, setTexto] = useState("");
  const [quando, setQuando] = useState<Momento>("agora");
  const [pensando, setPensando] = useState(false);
  const rodada = useRef(0);
  const conversa = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = conversa.current; if (el) el.scrollTop = el.scrollHeight; }, [s.falas.length, pensando]);
  useEffect(() => () => aoAndar([]), [aoAndar]);

  const recomecar = () => { rodada.current += 1; setS(INICIO); setPensando(false); aoAndar([]); };

  const seguir = async (entrada: Entrada) => {
    if (pensando || (entrada.tipo === "mensagem" && !entrada.texto.trim())) return;
    const esta = rodada.current;
    const falas: Fala[] = [...s.falas, entrada.tipo === "mensagem" ? { quem: "cliente", texto: entrada.texto.trim() } : { quem: "nota", texto: `Passaram ${duracao(s.espera)} sem resposta.` }];
    setTexto("");
    setS({ ...s, falas });
    setPensando(true);
    const ia: Ia | null = servidor?.chave ? {
      escolher: async (p) => (await chamarFuncao<{ caminho: string | null }>("atendente", { acao: "escolher", config, ...p })).caminho,
      conversar: ({ jaDisse, ...p }) => chamarFuncao("atendente", {
        acao: "conversar", config, nome: NOME, ja_disse: jaDisse, ...p,
        conversa: falas.filter((f) => f.quem !== "nota" && f.texto).map(({ quem, texto }) => ({ quem, texto })),
      }),
    } : null;
    const r = await andar(config, {
      agora: momento(config, quando), nome: NOME, empresa: empresa?.nome ?? "", comEquipe: s.comEquipe, lead: true, primeira: !s.falas.length,
      automaticasHoje: s.falas.filter((f) => f.quem === "atendente").length, respostasDaIaHoje: s.daIa,
    }, s.estado, entrada, ia);
    if (rodada.current !== esta) return;
    const novas = r.passos.map((p): Fala => (p.tipo === "texto" || p.tipo === "arquivo" ? { quem: "atendente", texto: p.valor, bloco: p.bloco, botoes: p.botoes, arquivo: p.arquivo } : p.tipo === "espera" ? { quem: "nota", texto: `Pausa de ${p.valor} s` } : { quem: "nota", texto: `${O_QUE_FEZ[p.tipo]}: ${p.tipo === "responsavel" ? pessoas[p.valor] ?? "alguém que saiu da equipe" : p.valor}` }));
    if (r.erroDaIa) novas.push({ quem: "nota", texto: `A IA não respondeu. ${mensagemErro(r.erroDaIa)}` });
    if (r.calado) novas.push({ quem: "nota", texto: r.calado });
    if (r.passar) novas.push({ quem: "nota", texto: ["A equipe assume a conversa.", r.resumo].filter(Boolean).join("\n") });
    else if (!r.calado && !r.estado.bloco) novas.push({ quem: "nota", texto: "O fluxo terminou." });
    if (r.trilha.length) aoAndar(r.trilha);
    setS({ falas: [...falas, ...novas], estado: r.estado, comEquipe: s.comEquipe || !!r.passar, daIa: s.daIa + r.falasDaIa, espera: r.esperaMin });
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
      <div className="border-b border-border px-4 py-2">
        <SegmentedControl rotuloGrupo="Horário do teste" compactoNoCelular={false} valor={quando} onChange={(q) => { setQuando(q); recomecar(); }}
          opcoes={[{ valor: "agora", rotulo: "Agora" }, { valor: "aberto", rotulo: "Aberto" }, { valor: "fechado", rotulo: "Fechado" }]} />
      </div>
      <div ref={conversa} role="log" aria-label="Conversa de teste" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {!s.falas.length && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Bot aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
            <p className="max-w-[15rem] text-sm text-muted-foreground">Escreva como se fosse um cliente. Nada é enviado de verdade.</p>
            <div className="flex flex-col items-center gap-2">{EXEMPLOS.map((e) => <Button key={e} type="button" variant="outline" size="sm" onClick={() => void seguir({ tipo: "mensagem", texto: e })}>{e}</Button>)}</div>
          </div>
        )}
        {s.falas.map((f, i) => f.quem === "nota" ? <p key={i} className="mx-auto max-w-[18rem] whitespace-pre-wrap text-center text-xs text-muted-foreground">{f.texto}</p> : (
          <div key={i} className={cn("flex flex-col gap-1", f.quem === "cliente" ? "items-end" : "items-start")}>
            <div className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm", f.quem === "cliente" ? "rounded-tr-sm bg-primary-fill text-primary-foreground" : "rounded-tl-sm border border-border bg-card", f.arquivo && "w-[88%]", f.arquivo?.tipo === "imagem" && "p-1.5")}>
              {f.arquivo && <ArquivoDaParte {...f.arquivo} tocar />}
              {f.texto && <span className={cn("block", f.arquivo && "mt-1 px-1")}>{f.botoes?.texto ?? f.texto}</span>}
            </div>
            {f.botoes && f.botoes.nomes.length > 0 && (
              <div role="group" aria-label="Botões da pergunta" className="flex w-[88%] flex-col gap-1">
                {f.botoes.nomes.map((n) => { const nome = nomeDoBotao(n, f.botoes!.nomes.length); return <Button key={n} type="button" variant="outline" size="sm" className="w-full text-primary" disabled={pensando || i !== ultimaPergunta} onClick={() => void seguir({ tipo: "mensagem", texto: nome })}>{nome}</Button>; })}
              </div>
            )}
          </div>
        ))}
        {pensando && <p role="status" className="text-xs text-muted-foreground">Escrevendo…</p>}
        {s.espera > 0 && !pensando && <Button type="button" variant="outline" size="sm" className="mx-auto flex" onClick={() => void seguir({ tipo: "prazo" })}><Clock aria-hidden="true" />Pular {duracao(s.espera)} sem resposta</Button>}
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void seguir({ tipo: "mensagem", texto }); }} className="flex gap-2 border-t border-border p-3">
        <Input aria-label="Mensagem do cliente" value={texto} maxLength={1000} placeholder="Mensagem do cliente" onChange={(e) => setTexto(e.target.value)} />
        <Button type="submit" size="icon" aria-label="Enviar no teste" disabled={!texto.trim() || pensando}><Send aria-hidden="true" /></Button>
      </form>
    </section>
  );
}
