import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, RotateCcw, Send } from "@/components/icones";
import { BotaoDeIcone } from "@/components/padrao";
import { SegmentedControl } from "@/components/layout/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { chamarFuncao } from "@/lib/api/funcoes";
import { decidir, type Config, type Modulo } from "@/lib/atendente";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";
import { momento, NOME_DO_MODULO, type Momento } from "./simulacao";

type Fala = { quem: "cliente" | "atendente" | "nota"; texto: string; rotulo?: string };
const INICIO = { falas: [] as Fala[], menuAberto: false, errosDeMenu: 0, avisadoEm: null as Date | null, comEquipe: false, daIa: 0 };
const NOME = "Ana";
const EXEMPLOS = ["Oi, bom dia", "Quanto custa?", "Quero falar com uma pessoa"];

/** Conversa de mentira com a configuração que está na tela, antes de salvar. Nada sai no WhatsApp. */
export function Simulador({ config, className }: { config: Config; className?: string }) {
  const { data: empresa } = useOrganizacao();
  const { data: estado } = useEstadoDoAtendente();
  const [s, setS] = useState(INICIO);
  const [texto, setTexto] = useState("");
  const [quando, setQuando] = useState<Momento>("agora");
  const [pensando, setPensando] = useState(false);
  const rodada = useRef(0);
  const fim = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = fim.current; if (el) el.scrollTop = el.scrollHeight; }, [s.falas.length, pensando]);

  const recomecar = () => { rodada.current += 1; setS(INICIO); setPensando(false); };

  const mandar = async (dito: string) => {
    if (!dito.trim() || pensando) return;
    const esta = rodada.current;
    setTexto("");
    const falas: Fala[] = [...s.falas, { quem: "cliente", texto: dito.trim() }];
    const automaticas = falas.filter((f) => f.quem === "atendente").length;
    const d = decidir(config, {
      texto: dito, agora: momento(config, quando), nome: NOME, empresa: empresa?.nome ?? "", diasParada: s.falas.length ? 0 : null, comEquipe: s.comEquipe, lead: true,
      menuAberto: s.menuAberto, errosDeMenu: s.errosDeMenu, avisadoEm: s.avisadoEm, automaticasHoje: automaticas, respostasDaIaHoje: s.daIa, iaDisponivel: !!estado?.chave,
    });
    const nomes = (m: Modulo[]) => [...new Set(m)].map((x) => NOME_DO_MODULO[x]).join(" e ");
    if (d.texto) falas.push({ quem: "atendente", texto: d.texto, rotulo: nomes(d.modulos) });
    if (d.calado) falas.push({ quem: "nota", texto: d.calado });
    const depois = { ...s, falas, menuAberto: d.menuAberto, errosDeMenu: d.errosDeMenu, avisadoEm: d.avisou ? new Date() : s.avisadoEm, comEquipe: s.comEquipe || !!d.passar };
    if (d.passar) falas.push({ quem: "nota", texto: `Conversa passada para a equipe. ${d.passar}` });
    setS(depois);
    if (!d.ia) return;

    setPensando(true);
    try {
      const r = await chamarFuncao<{ resposta: string; passar: boolean; resumo: string }>("atendente", {
        acao: "testar", config, nome: NOME, instrucao: d.ia.instrucao, ja_disse: d.texto,
        conversa: falas.filter((f) => f.quem !== "nota").map(({ quem, texto }) => ({ quem, texto })),
      });
      if (rodada.current !== esta) return;
      setS({ ...depois, daIa: s.daIa + 1, comEquipe: r.passar, falas: [...falas, { quem: "atendente", texto: r.resposta, rotulo: "IA" },
        ...(r.passar ? [{ quem: "nota" as const, texto: `Conversa passada para a equipe.${r.resumo ? ` ${r.resumo}` : ""}` }] : [])] });
    } catch (e) {
      if (rodada.current === esta) setS({ ...depois, falas: [...falas, { quem: "nota", texto: `A IA não respondeu. ${mensagemErro(e)}` }] });
    } finally {
      if (rodada.current === esta) setPensando(false);
    }
  };

  return (
    <section aria-label="Testar o atendente" className={cn("flex min-h-0 flex-col overflow-hidden rounded-lg bg-card shadow-card", className)}>
      <header className="flex items-center gap-2 border-b border-border py-2 pl-4 pr-2">
        <h2 className="vx-titulo-item min-w-0 flex-1">Testar</h2>
        <BotaoDeIcone aria-label="Recomeçar a conversa" icone={<RotateCcw aria-hidden="true" />} disabled={!s.falas.length} onClick={recomecar} />
      </header>
      <div className="border-b border-border px-4 py-2">
        <SegmentedControl rotuloGrupo="Horário do teste" compactoNoCelular={false} valor={quando} onChange={(q) => { setQuando(q); recomecar(); }}
          opcoes={[{ valor: "agora", rotulo: "Agora" }, { valor: "aberto", rotulo: "Aberto" }, { valor: "fechado", rotulo: "Fechado" }]} />
      </div>
      <div ref={fim} role="log" aria-label="Conversa de teste" tabIndex={0} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-background px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {!s.falas.length && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <Bot aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
            <p className="max-w-[15rem] text-sm text-muted-foreground">Escreva como se fosse um cliente. Nada é enviado de verdade.</p>
            <div className="flex flex-col items-center gap-2">{EXEMPLOS.map((e) => <Button key={e} type="button" variant="outline" size="sm" onClick={() => void mandar(e)}>{e}</Button>)}</div>
          </div>
        )}
        {s.falas.map((f, i) => f.quem === "nota" ? <p key={i} className="mx-auto max-w-[18rem] whitespace-pre-wrap text-center text-xs text-muted-foreground">{f.texto}</p> : (
          <div key={i} className={cn("flex flex-col", f.quem === "cliente" ? "items-start" : "items-end")}>
            <div className={cn("max-w-[88%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm", f.quem === "cliente" ? "border border-border bg-card" : "bg-primary-fill text-primary-foreground")}>{f.texto}</div>
            {f.rotulo && <span className="mt-1 px-1 text-xs text-muted-foreground">{f.rotulo}</span>}
          </div>
        ))}
        {pensando && <p role="status" className="text-right text-xs text-muted-foreground">Escrevendo…</p>}
      </div>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void mandar(texto); }} className="flex gap-2 border-t border-border p-3">
        <Input aria-label="Mensagem do cliente" value={texto} maxLength={1000} placeholder="Mensagem do cliente" onChange={(e) => setTexto(e.target.value)} />
        <Button type="submit" size="icon" aria-label="Enviar no teste" disabled={!texto.trim() || pensando}><Send aria-hidden="true" /></Button>
      </form>
    </section>
  );
}
