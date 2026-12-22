import { useState, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff } from "@/components/icones";
import vionexLogo from "@/assets/vionex-logo-sidebar.png";
import fundo from "@/assets/acesso.webp";
import { Input } from "@/components/ui/input";

/** Autoria da foto do fundo: a licença (CC BY 2.0) pede o crédito à vista. */
const FOTO = {
  autor: "daveynin",
  origem: "https://www.flickr.com/photos/daveynin/7417096292",
  licenca: "https://creativecommons.org/licenses/by/2.0/deed.pt-br",
};

/**
 * A casca das telas de ACESSO: entrar, criar conta, nova senha e aceite de convite.
 *
 * Um cartão branco no centro, sobre a foto de uma sala de exame. A foto é só
 * cenário (`alt` vazio): se não carregar, fica o fundo neutro e nada se perde.
 * Sempre no tema claro (`vx-claro`): o cartão é branco também para quem usa o
 * CRM no escuro.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="vx-claro relative isolate flex min-h-dvh flex-col bg-secondary text-foreground">
      <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden">
        <img src={fundo} alt="" className="h-full w-full object-cover object-[30%_50%]" />
        <div className="absolute inset-0 bg-foreground/10" />
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[440px] rounded-lg bg-card p-7 shadow-janela sm:p-11">
          <img src={vionexLogo} alt="Vionex" width={100} height={36} className="mb-7 h-9 w-auto" />
          {children}
        </div>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-1 px-4 pb-4 text-xs text-white sm:justify-end sm:px-6">
        <span className="rounded bg-black/55 px-2 py-0.5">
          Foto: <a href={FOTO.origem} target="_blank" rel="noopener noreferrer" className="hover:underline">{FOTO.autor}</a>
          {" · "}
          <a href={FOTO.licenca} target="_blank" rel="noopener noreferrer license" className="hover:underline">CC BY 2.0</a>
        </span>
      </footer>
    </div>
  );
}

/** Título e linha de apoio do formulário: os mesmos nas três telas. */
export function AuthTitulo({ titulo, apoio }: { titulo: string; apoio?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="vx-titulo-tela md:!text-2xl">{titulo}</h1>
      {apoio && <p className="mt-1.5 text-sm text-muted-foreground">{apoio}</p>}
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
