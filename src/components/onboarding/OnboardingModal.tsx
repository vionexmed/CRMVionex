import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, Mail, Upload, Users } from "@/components/icones";
import { PassoDaEmpresa } from "@/components/onboarding/PassoDaEmpresa";
import { PassoDoFunil } from "@/components/onboarding/PassoDoFunil";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { usePipelines } from "@/hooks/queries/usePipelines";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import { esquecerOrigem, origemGuardada } from "@/lib/origem";
import { cn } from "@/lib/utils";

const TITULOS = [
  ["", "Confirme os dados da empresa para começar."],
  ["Como sua equipe vende?", "Escolha um modelo de funil. As etapas podem mudar depois, em Configurações."],
  ["Tudo pronto", "Escolha por onde continuar, ou vá direto para o Início."],
] as const;

const PROXIMOS = [
  { rotulo: "Conectar meu e-mail", icone: Mail, para: "/settings/email" },
  { rotulo: "Importar contatos", icone: Upload, para: "/settings/integrations?aba=import-export" },
  { rotulo: "Convidar a equipe", icone: Users, para: "/team" },
];

/**
 * Primeiro acesso: empresa, funil e pronto.
 *
 * Só para o PROPRIETÁRIO. Ele renomeia a empresa e cria o funil de todo mundo, e o banco recusa
 * a gravação dos demais. O passo em que abre vem do que já existe no banco, não de um número
 * guardado: quem fechou o navegador no meio continua do ponto certo.
 *
 * `?configurar=1` reabre por escolha (é o destino do antigo `/setup`).
 */
export function OnboardingModal() {
  const { user, profile, role, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const agir = useAcao();
  const pedido = params.get("configurar") === "1";
  const [fechado, setFechado] = useState(false);
  const [escolhido, setEscolhido] = useState<number | null>(null);

  const mostrar = !!user && role === "owner" && !!profile && !(profile.onboarding_completed && !pedido) && (pedido || !fechado);
  // Quem entrou com o Google não passou pelo formulário, que é quem conta de onde a pessoa veio.
  useEffect(() => {
    const origem = mostrar && !pedido ? origemGuardada() : undefined;
    if (origem) void supabase.rpc("guardar_origem", { _origem: origem }).then(({ error }) => { if (!error) esquecerOrigem(); });
  }, [mostrar, pedido]);
  const { data: organizacao } = useOrganizacao();
  const { data: funis } = usePipelines();
  if (!mostrar || !organizacao || !funis) return null;

  const ajustes = organizacao.settings;
  const empresaPronta = !!(ajustes.currency ?? ajustes.default_currency ?? ajustes.segment);
  const temFunil = funis.length > 0;
  const passo = escolhido ?? (pedido || !empresaPronta ? 0 : temFunil ? 2 : 1);

  const concluir = async (destino?: string) => {
    setFechado(true);
    setEscolhido(null);
    if (!profile.onboarding_completed) {
      await agir(() => gravar(supabase.from("profiles").update({ onboarding_completed: true }).eq("id", user.id)), { erro: "Não deu para guardar a conclusão" });
      void refreshProfile();
    }
    if (destino) navigate(destino);
    else if (pedido) setParams((p) => { p.delete("configurar"); return p; }, { replace: true });
  };

  const podeFechar = pedido || passo === 2;
  const primeiroNome = profile.name?.trim().split(" ")[0];
  const [titulo, descricao] = TITULOS[passo];
  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && podeFechar) void concluir(); }}>
      <DialogContent className={cn("sm:max-w-md", !podeFechar && "[&>.vx-overlay-close]:hidden")}>
        <DialogHeader>
          <p className="text-xs text-muted-foreground">Passo {passo + 1} de 3</p>
          <DialogTitle>{titulo || (primeiroNome ? `Boas-vindas, ${primeiroNome}` : "Boas-vindas")}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {passo === 0 && (
          <PassoDaEmpresa nome={organizacao.nome} moeda={String(ajustes.currency ?? ajustes.default_currency ?? "BRL")} onSeguir={() => setEscolhido(temFunil ? 2 : 1)} />
        )}
        {passo === 1 && <PassoDoFunil onVoltar={() => setEscolhido(0)} onSeguir={() => setEscolhido(2)} />}
        {passo === 2 && (
          <>
            <ul className="divide-y divide-border rounded-lg border border-border">
              {PROXIMOS.map(({ rotulo, icone: Icone, para }) => (
                <li key={para}>
                  <button type="button" onClick={() => void concluir(para)}
                    className="flex min-h-row w-full items-center gap-3 px-3 text-left text-sm transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <Icone aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
                    <span className="flex-1">{rotulo}</span>
                    <ChevronRight aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
            <DialogFooter><Button onClick={() => void concluir("/dashboard")}>Ir para o Início</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
