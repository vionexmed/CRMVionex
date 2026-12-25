import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Bug, Check, Copy, Home, RefreshCw } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { EMAIL_DE_SUPORTE } from "@/lib/plataforma";
import { montarPecas, type Motivo } from "./pecas";
import { PecasSoltas, type Arrumacao } from "./PecasSoltas";

export type { Motivo };

const TEXTO: Record<Motivo, [titulo: string, apoio: string]> = {
  caiu: ["Esta tela caiu", "Pode jogar a turma para o alto, eles gostam. O que você já tinha salvo continua salvo."],
  endereco: ["Esta página não existe", "O endereço mudou, ou alguma letra saiu do lugar."],
  internet: ["Cadê a internet?", "Assim que ela voltar, esta tela volta sozinha."],
  versao: ["Tem versão nova do CRM", "Esta aba ficou com a antiga. Recarregue para continuar."],
};
const DE_NOVO = ["Caiu de novo", "Arrumar a tela não bastou. Recarregue a página ou chame a gente."] as const;

/** A tela de erro nunca pode cair: se as peças falharem, ficam o texto e os botões. */
class SemPecas extends Component<{ children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() { return { falhou: true }; }
  render() { return this.state.falhou ? null : this.props.children; }
}

/**
 * Ocupa o lugar que caiu, seja a janela, a página ou uma ficha. As peças da tela despencam, dá para
 * jogar com elas, e o botão as põe de volta no lugar antes de tentar outra vez. Não usa a rota nem
 * consulta nada: aparece também quando é o CRM inteiro que não abriu.
 */
export function TelaDeErro({ motivo, erro, id, deNovo, aoTentar, aoVoltar, naFicha, recado, acao }: {
  motivo: Motivo;
  erro?: string;
  id?: string;
  /** Já tentou e não adiantou. */
  deNovo?: boolean;
  aoTentar?: () => void;
  aoVoltar?: () => void;
  naFicha?: boolean;
  /** Quando quem vê não é da equipe: outro texto, e no lugar dos botões, este. */
  recado?: readonly [titulo: string, apoio: string];
  acao?: ReactNode;
}) {
  const pecas = useRef<Arrumacao>(null);
  const texto = useRef<HTMLDivElement>(null);
  const [arrumando, setArrumando] = useState(false);
  const [soltas] = useState(() => montarPecas(motivo));
  const livreApartirDe = useCallback(() => (texto.current ? texto.current.offsetTop + texto.current.offsetHeight : 0), []);
  const recarregar = () => window.location.reload();
  const tentar = aoTentar ?? recarregar;
  const arrumar = async () => {
    if (arrumando) return;
    setArrumando(true);
    // Se a animação falhar, o que importa é tentar.
    await pecas.current?.arrumar().catch(() => {});
    setArrumando(false);
    tentar();
  };

  const voltarSozinha = useRef(tentar);
  voltarSozinha.current = tentar;
  useEffect(() => {
    if (motivo !== "internet") return;
    const voltou = () => voltarSozinha.current();
    window.addEventListener("online", voltou);
    return () => window.removeEventListener("online", voltou);
  }, [motivo]);

  const [titulo, apoio] = recado ?? (deNovo ? DE_NOVO : TEXTO[motivo]);
  const suporte = `mailto:${EMAIL_DE_SUPORTE}?subject=${encodeURIComponent(`Erro no CRM ${id ?? ""}`.trim())}&body=${encodeURIComponent(`Erro: ${erro ?? ""}\nCódigo: ${id ?? ""}\nTela: ${window.location.href}\n\nO que você estava fazendo:\n`)}`;
  return (
    <div role="alert" data-erro className="vx-tela-de-erro absolute inset-0 isolate flex flex-col items-center overflow-hidden px-6 text-center text-foreground">
      <SemPecas><PecasSoltas ref={pecas} pecas={soltas} livreApartirDe={livreApartirDe} /></SemPecas>
      <div ref={texto} className="pointer-events-none flex w-full max-w-md flex-col items-center pt-[clamp(2rem,12vh,7rem)] [&_:is(a,button,summary,code)]:pointer-events-auto">
        <h1 className="vx-titulo-tela !text-3xl !leading-tight tracking-tight">{titulo}</h1>
        <p className="mt-2 text-balance text-base text-muted-foreground">{apoio}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {recado ? acao : motivo === "endereco" ? (
            <>
              <Button asChild size="lg"><a href="/dashboard"><Home aria-hidden="true" />Ir para o Início</a></Button>
              {aoVoltar && <Button size="lg" variant="outline" onClick={aoVoltar}><ArrowLeft aria-hidden="true" />Voltar</Button>}
            </>
          ) : deNovo ? (
            <>
              <Button size="lg" onClick={recarregar}><RefreshCw aria-hidden="true" />Recarregar a página</Button>
              <Button asChild size="lg" variant="outline"><a href={suporte}><Bug aria-hidden="true" />Avisar o suporte</a></Button>
            </>
          ) : (
            <>
              <Button size="lg" disabled={arrumando} onClick={() => void arrumar()}>
                <RefreshCw aria-hidden="true" className={arrumando ? "animate-spin" : undefined} />
                {motivo === "versao" ? "Recarregar" : motivo === "internet" ? "Tentar agora" : naFicha ? "Arrumar a ficha" : "Arrumar a tela"}
              </Button>
              {!naFicha && motivo === "caiu" && <Button asChild size="lg" variant="outline"><a href="/dashboard"><Home aria-hidden="true" />Ir para o Início</a></Button>}
            </>
          )}
        </div>
        {erro && motivo === "caiu" && <Detalhes erro={erro} id={id} />}
      </div>
    </div>
  );
}

/** O texto técnico só interessa a quem vai consertar: fica guardado, pronto para copiar. */
function Detalhes({ erro, id }: { erro: string; id?: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = () => void navigator.clipboard?.writeText([id, erro, window.location.href].filter(Boolean).join("\n")).then(() => setCopiado(true), () => {});
  return (
    <details className="group mt-4 w-full text-sm">
      <summary className="mx-auto w-fit cursor-pointer list-none rounded px-2 py-1.5 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="group-open:hidden">Ver o que aconteceu</span><span className="hidden group-open:inline">Esconder</span>
      </summary>
      <div className="mt-2 rounded-xl bg-card p-3 text-left shadow-card">
        <code className="block max-h-24 select-text overflow-y-auto break-words font-mono text-xs">{erro}</code>
        <div className="mt-2 flex items-center justify-between gap-3">
          <code className="select-text truncate font-mono text-xs text-muted-foreground">{id}</code>
          <Button size="sm" variant="outline" onClick={copiar}>{copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copiado ? "Copiado" : "Copiar"}</Button>
        </div>
      </div>
    </details>
  );
}
