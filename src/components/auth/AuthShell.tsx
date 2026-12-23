import { useState, type ReactNode } from "react";
import { AlertCircle, Check, Eye, EyeOff, MessageSquare } from "@/components/icones";
import { MarcaDaPlataforma } from "@/components/layout/Marca";
import { Input } from "@/components/ui/input";

const ETAPAS = ["Novo", "Conversa", "Proposta", "Ganho"];

/**
 * O que o CRM faz, contado por ele mesmo: a mensagem chega, alguém responde, vira negócio e anda até
 * fechar. É desenho (`aria-hidden`), só com CSS (`.vx-cena`, no index.css). Quem pediu menos movimento
 * vê o quadro final parado.
 */
function CenaDoCrm() {
  return (
    <div aria-hidden="true" className="vx-cena w-full max-w-[440px] select-none space-y-4 text-sm">
      <div data-passo="1" className="flex items-end gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10"><MessageSquare filled className="h-4 w-4 text-[hsl(var(--marca-120))]" /></span>
        <p className="rounded-2xl rounded-bl-sm bg-white/10 px-4 py-2.5">Oi! Vocês conseguem me mandar um orçamento hoje?</p>
      </div>
      <p data-passo="2" className="ml-auto w-fit rounded-2xl rounded-br-sm bg-[hsl(var(--marca-80))] px-4 py-2.5">Claro, Marina! Já estou enviando.</p>
      <div data-passo="3" className="rounded-xl border border-white/10 bg-white/[0.06] p-5 shadow-janela">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 font-semibold">ML</span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">Marina Lopes</span><span className="block text-xs text-white/60">Pelo WhatsApp</span></span>
          <span className="text-lg font-semibold tabular-nums">R$ 4.800</span>
        </div>
        <div className="relative mt-5 h-1.5 overflow-hidden rounded-full bg-white/10"><span data-barra className="absolute inset-0 origin-left rounded-full" /></div>
        <ol className="mt-3 grid grid-cols-4 text-xs text-white/60">
          {ETAPAS.map((e, i) => <li key={e} data-etapa={i + 1} className="flex items-center gap-1 last:justify-end [&:not(:first-child):not(:last-child)]:justify-center">{i === 3 && <Check className="h-3.5 w-3.5" />}{e}</li>)}
        </ol>
      </div>
    </div>
  );
}

/**
 * A casca das telas de ACESSO: entrar, criar conta, nova senha e aceite de convite.
 *
 * O formulário de um lado, o CRM trabalhando do outro. No celular fica só o formulário.
 * Sempre no tema claro (`vx-claro`), também para quem usa o CRM no escuro.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="vx-claro flex min-h-dvh bg-card text-foreground">
      <main className="flex min-w-0 flex-1 flex-col px-6 py-8 sm:px-10">
        <MarcaDaPlataforma />
        <div className="flex flex-1 items-center justify-center py-10"><div className="w-full max-w-[380px]">{children}</div></div>
      </main>
      <aside className="vx-palco relative hidden w-[54%] flex-col justify-between overflow-hidden p-12 text-white lg:flex xl:p-16">
        <div className="flex flex-1 items-center justify-center"><CenaDoCrm /></div>
        <div className="max-w-[560px]">
          <p className="text-balance text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Da primeira mensagem ao negócio fechado.</p>
          <p className="mt-4 text-balance text-base text-white/65">WhatsApp, Instagram, e-mail, ligações e vendas da sua equipe num lugar só.</p>
        </div>
      </aside>
    </div>
  );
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
