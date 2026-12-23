import { Component, Suspense, useState, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff } from "@/components/icones";
import { MarcaDaPlataforma } from "@/components/layout/Marca";
import { Input } from "@/components/ui/input";
import { lazyChunk } from "@/lib/lazy-chunk";

// Depois do formulário: quem veio entrar não espera o filme.
const FilmeDoAcesso = lazyChunk(() => import("@/components/auth/FilmeDoAcesso").then((m) => ({ default: m.FilmeDoAcesso })));

/**
 * A casca das telas de ACESSO: entrar, criar conta, nova senha e aceite de convite.
 *
 * Página branca, formulário à esquerda e, na lateral direita, um filme da plataforma. O filme é só
 * cenário: não encosta no formulário, some no celular e, se não carregar, fica o fundo escuro. Sempre no
 * tema claro (`vx-claro`), também para quem usa o CRM no escuro.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="vx-claro grid min-h-dvh bg-card text-foreground lg:grid-cols-[minmax(26rem,5fr)_6fr]">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <MarcaDaPlataforma className="text-xl" />
        <main className="m-auto w-full max-w-[360px] py-10">{children}</main>
      </div>
      <aside className="vx-palco sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] overflow-hidden rounded-2xl lg:block">
        <CaixaDoFilme><Suspense fallback={null}><FilmeDoAcesso /></Suspense></CaixaDoFilme>
      </aside>
    </div>
  );
}

/** O filme que não carregou (publicação nova, rede ruim) não pode derrubar o acesso. */
class CaixaDoFilme extends Component<{ children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() { return { falhou: true }; }
  render() { return this.state.falhou ? null : this.props.children; }
}

/** Título e linha de apoio do formulário: os mesmos nas três telas. */
export function AuthTitulo({ titulo, apoio }: { titulo: string; apoio?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="vx-titulo-tela !text-3xl !leading-tight tracking-tight">{titulo}</h1>
      {apoio && <p className="mt-2 text-sm text-muted-foreground">{apoio}</p>}
    </div>
  );
}

/**
 * O erro DENTRO do formulário, junto do botão que falhou.
 *
 * Era só toast: some em cinco segundos, aparece no canto oposto ao foco e o
 * leitor de tela pode nem anunciar. Aqui ele fica até a próxima tentativa.
 */
export function AuthErro({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null;
  return (
    <div role="alert" className="flex gap-2.5 rounded-md border border-destructive/25 bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
      <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{mensagem}</span>
    </div>
  );
}

/**
 * Senha com mostrar/ocultar e aviso de Caps Lock.
 *
 * Os dois resolvem o erro mais comum de entrada que não é esquecimento: digitar
 * certo com a tecla errada travada, sem ver o que foi digitado.
 */
export function CampoSenha({
  id, value, onChange, autoComplete, placeholder, minLength, invalido,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  minLength?: number;
  invalido?: boolean;
}) {
  const [visivel, setVisivel] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const lerCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);
  return (
    <div>
      <div className="relative">
        <Input
          id={id}
          type={visivel ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          minLength={minLength}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyUp={lerCaps}
          onKeyDown={lerCaps}
          onBlur={() => setCapsLock(false)}
          aria-invalid={invalido || undefined}
          aria-describedby={capsLock ? `${id}-caps` : undefined}
          className="h-10 pr-11"
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
          aria-pressed={visivel}
          className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {visivel ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
        </button>
      </div>
      {capsLock && <p id={`${id}-caps`} className="mt-1.5 text-xs text-warning">Caps Lock está ativado.</p>}
    </div>
  );
}
