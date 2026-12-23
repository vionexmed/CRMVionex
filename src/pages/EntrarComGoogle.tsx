import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "@/components/icones";
import { supabase } from "@/integrations/supabase/client";
import { lerVoltaDoGoogle } from "@/lib/entrar-com-google";
import { contarCadastro, medicaoLigada } from "@/lib/medicao";

/** Por onde o Google devolve a pessoa. Fica na tela só o tempo de conferir; se falhar, a entrada diz o motivo. */
export default function EntrarComGoogle() {
  const navigate = useNavigate();
  const lido = useRef(false);
  useEffect(() => {
    if (lido.current) return;
    lido.current = true;
    const hash = window.location.hash;
    // A prova sai do endereço antes de tudo: não fica no histórico do navegador.
    window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      try {
        const { token, nonce } = lerVoltaDoGoogle(hash);
        const { data, error } = await supabase.auth.signInWithIdToken({ provider: "google", token, nonce });
        if (error) throw error;
        // Conta que nasceu agora: conta para o anúncio, e a página troca por inteiro para os códigos dele não entrarem no CRM.
        if (data.user && Date.now() - Date.parse(data.user.created_at) < 120_000) await contarCadastro();
        if (medicaoLigada()) window.location.replace("/dashboard"); else navigate("/dashboard", { replace: true });
      } catch (e) {
        navigate(`/#${new URLSearchParams({ error_description: e instanceof Error ? e.message : "A entrada com o Google não foi concluída. Tente de novo." })}`, { replace: true });
      }
    })();
  }, [navigate]);
  return (
    <main className="vx-claro flex min-h-dvh items-center justify-center gap-3 bg-card text-sm text-muted-foreground">
      <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /><p role="status">Entrando…</p>
    </main>
  );
}
