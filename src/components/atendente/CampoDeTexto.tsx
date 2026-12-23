import { useRef } from "react";
import { Campo } from "@/components/padrao";
import { Textarea } from "@/components/ui/textarea";
import { VARIAVEIS } from "@/lib/atendente";

const ROTULOS: Record<(typeof VARIAVEIS)[number], string> = { nome: "Nome da pessoa", empresa: "Sua empresa", saudacao: "Bom dia / boa tarde" };

/** Uma mensagem do atendente, com os botões que inserem o que muda de pessoa para pessoa. */
export function CampoDeTexto({ rotulo, valor, mudar, linhas = 3, ajuda, placeholder, variaveis = true, guardados = [] }: {
  rotulo: string; valor: string; mudar: (v: string) => void; linhas?: number; ajuda?: string; placeholder?: string; variaveis?: boolean;
  /** O que as perguntas do fluxo guardam: também dá para usar no texto. */
  guardados?: string[];
}) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const inserir = (v: string) => {
    const el = campo.current;
    const [a, b] = el ? [el.selectionStart, el.selectionEnd] : [valor.length, valor.length];
    mudar(`${valor.slice(0, a)}{${v}}${valor.slice(b)}`);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + v.length + 2, a + v.length + 2); });
  };
  return (
    <div className="space-y-1.5">
      <Campo rotulo={rotulo} ajuda={ajuda}>
        <Textarea ref={campo} rows={linhas} maxLength={2000} value={valor} placeholder={placeholder} onChange={(e) => mudar(e.target.value)} />
      </Campo>
      {variaveis && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          Inserir
          {[...VARIAVEIS.map((v) => [v, ROTULOS[v]] as const), ...guardados.map((g) => [g, g] as const)].map(([v, r]) => (
            <button key={v} type="button" onClick={() => inserir(v)} className="min-h-6 rounded-full border border-border px-2 text-foreground outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">{r}</button>
          ))}
        </p>
      )}
    </div>
  );
}
