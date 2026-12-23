import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { enderecoDoGoogle } from "@/lib/entrar-com-google";
import { dentroDeAplicativo } from "@/lib/navegador";
import { contasLigadas, lerContasDoAparelho, type Conta } from "@/lib/api/contas-de-entrada";

/** Os logos oficiais, sem alterar cor nem forma: é o que Google e Microsoft pedem nestes botões. */
const LOGOS: Record<Conta, ReactNode> = {
  google: (
    <svg viewBox="0 0 18 18" aria-hidden="true" className="h-[18px] w-[18px]">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  ),
  azure: (
    <svg viewBox="0 0 18 18" aria-hidden="true" className="h-[18px] w-[18px]">
      <path fill="#F25022" d="M1 1h7.6v7.6H1z" /><path fill="#7FBA00" d="M9.4 1H17v7.6H9.4z" /><path fill="#00A4EF" d="M1 9.4h7.6V17H1z" /><path fill="#FFB900" d="M9.4 9.4H17V17H9.4z" />
    </svg>
  ),
};
const NOMES: Record<Conta, string> = { google: "Continuar com o Google", azure: "Continuar com a Microsoft" };

/**
 * Entrar com a conta que a pessoa já tem. Cada botão só existe enquanto a opção está ligada no Supabase:
 * ligar ou desligar lá muda a tela sozinho, e nunca há botão que dá erro.
 */
export function EntrarComConta({ onErro }: { onErro: (e: unknown) => void }) {
  const [ligadas, setContas] = useState(lerContasDoAparelho);
  const [noAplicativo] = useState(() => dentroDeAplicativo());
  const contas = noAplicativo ? ligadas.filter((c) => c !== "google") : ligadas;
  const [indo, setIndo] = useState<Conta | null>(null);
  useEffect(() => {
    let vale = true;
    void contasLigadas().then((c) => { if (vale && c) setContas((antes) => (antes.join() === c.join() ? antes : c)); });
    // "Voltar" na tela do Google devolve esta página como estava, com o botão ainda girando.
    const voltou = (e: PageTransitionEvent) => { if (e.persisted) setIndo(null); };
    window.addEventListener("pageshow", voltou);
    return () => { vale = false; window.removeEventListener("pageshow", voltou); };
  }, []);

  if (!contas.length) return null;
  const entrar = async (conta: Conta) => {
    setIndo(conta);
    try {
      if (conta === "google") { window.location.assign(await enderecoDoGoogle()); return; }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: conta, options: { redirectTo: window.location.origin, queryParams: { prompt: "select_account" }, scopes: "email" },
      });
      if (error) throw error;
    } catch (e) { setIndo(null); onErro(e); }
  };
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />ou<span className="h-px flex-1 bg-border" /></div>
      <div className="space-y-3">
        {contas.map((c) => (
          <Button key={c} type="button" variant="outline" className="h-10 w-full" disabled={!!indo} onClick={() => void entrar(c)}>
            {indo === c ? <Loader2 aria-hidden="true" className="animate-spin" /> : LOGOS[c]}{NOMES[c]}
          </Button>
        ))}
      </div>
    </>
  );
}
