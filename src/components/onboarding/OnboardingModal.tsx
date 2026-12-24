import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MarcaDaPlataforma } from "@/components/layout/Marca";
import { PassoDaEmpresa } from "@/components/onboarding/PassoDaEmpresa";
import { PassoDaRotina } from "@/components/onboarding/PassoDaRotina";
import { PassoDoFunil } from "@/components/onboarding/PassoDoFunil";
import { PassoDoRamo } from "@/components/onboarding/PassoDoRamo";
import { PassoPronto } from "@/components/onboarding/PassoPronto";
import { EtiquetaDaEmpresa, Previa } from "@/components/onboarding/Previa";
import type { PassoProps, Rascunho } from "@/components/onboarding/rascunho";
import { CheckCircle2 } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useOrganizacao, useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { usePipelines } from "@/hooks/queries/usePipelines";
import { useAcao } from "@/hooks/useAcao";
import { useCriarFunil } from "@/hooks/useCriarFunil";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { formatarTelefone } from "@/lib/contato-formato";
import { empresaDeSettings } from "@/lib/empresa-documento";
import { gravar } from "@/lib/erro-supabase";
import { marcaDeSettings } from "@/lib/marca-da-empresa";
import { esquecerOrigem, origemGuardada } from "@/lib/origem";
import { funilDoRamo, lerPerfil, SEM_NOME } from "@/lib/perfil-da-empresa";
import { cn } from "@/lib/utils";

const TITULOS = [
  ["", "Conte quem é a empresa, e o CRM já fica com a cara dela."],
  ["O que vocês fazem?", "Escolha o que mais se parece, e o funil já nasce no jeito do seu negócio."],
  ["Como é a rotina?", "Assim o CRM mostra primeiro o que mais ajuda vocês."],
  ["Como vocês vendem?", "O funil mostra em que ponto está cada venda. As etapas podem mudar depois."],
  ["Tudo pronto", "Pelo que você contou, comece por aqui."],
] as const;
const ULTIMO = TITULOS.length - 1;

/**
 * Primeiro acesso: a empresa, o que ela faz, a rotina, o funil e pronto.
 *
 * Só para o PROPRIETÁRIO. Ele dá nome à empresa e cria o funil de todo mundo, e o banco recusa
 * a gravação dos demais. O passo em que abre vem do que já existe no banco, não de um número
 * guardado: quem fechou o navegador no meio continua do ponto certo.
 *
 * `?configurar=1` reabre por escolha (é o destino do antigo `/setup`).
 */
export function OnboardingModal() {
  const { user, profile, role } = useAuth();
  const [params] = useSearchParams();
  const pedido = params.get("configurar") === "1";
  const [fechado, setFechado] = useState(false);

  const mostrar = !!user && role === "owner" && !!profile && !(profile.onboarding_completed && !pedido) && (pedido || !fechado);
  // Quem entrou com o Google não passou pelo formulário, que é quem conta de onde a pessoa veio.
  useEffect(() => {
    const origem = mostrar && !pedido ? origemGuardada() : undefined;
    if (origem) void supabase.rpc("guardar_origem", { _origem: origem }).then(({ error }) => { if (!error) esquecerOrigem(); });
  }, [mostrar, pedido]);
  const { data: organizacao } = useOrganizacao();
  const { data: funis } = usePipelines();
  if (!mostrar || !organizacao || !funis) return null;
  return <BoasVindas pedido={pedido} organizacao={organizacao} temFunil={funis.length > 0} aoFechar={() => setFechado(true)} />;
}

function BoasVindas({ pedido, organizacao, temFunil, aoFechar }: {
  pedido: boolean; organizacao: { nome: string; settings: Record<string, Json> }; temFunil: boolean; aoFechar: () => void;
}) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const agir = useAcao();
  const salvar = useSalvarOrganizacao();
  const criarFunil = useCriarFunil();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho>(() => {
    const { nome, settings } = organizacao, perfil = lerPerfil(settings.perfil), doCadastro = user?.user_metadata?.empresa;
    return {
      ...perfil, moeda: typeof settings.currency === "string" ? settings.currency : "BRL", marca: marcaDeSettings(settings), funil: funilDoRamo(perfil.ramo),
      nome: nome !== SEM_NOME ? nome : typeof doCadastro === "string" ? doCadastro : "",
    };
  });
  // A moeda não diz nada: toda conta já nasce com uma. O que prova que a pessoa respondeu é o perfil.
  const [passo, setPasso] = useState(() => (pedido || !organizacao.settings.perfil ? 0 : !rascunho.ramo || !rascunho.equipe ? 1 : !rascunho.dor ? 2 : temFunil ? ULTIMO : 3));

  // A cor da logo veste a tela enquanto a pessoa responde. Fechou sem salvar, volta a que estava valendo.
  const { setCorDaEmpresa } = useTheme();
  const corSalva = useRef("");
  useEffect(() => { corSalva.current = marcaDeSettings(organizacao.settings).cor; }, [organizacao]);
  useEffect(() => setCorDaEmpresa(rascunho.marca.cor || null), [rascunho.marca.cor, organizacao, setCorDaEmpresa]);
  useEffect(() => () => setCorDaEmpresa(corSalva.current || null), [setCorDaEmpresa]);

  const abriu = useRef(false);
  useEffect(() => {
    // No primeiro, o cursor já está no nome da empresa. Nos outros, o título é o que há para ler.
    if (abriu.current || passo > 0) titulo.current?.focus({ preventScroll: true });
    abriu.current = true;
    titulo.current?.closest("[data-overlay-scroll]")?.scrollTo?.({ top: 0 });
  }, [passo]);

  const mudar: PassoProps["mudar"] = (parte) => setRascunho((r) => ({ ...r, ...parte, ...(parte.ramo !== undefined && { funil: funilDoRamo(parte.ramo) }) }));
  const seguir: PassoProps["seguir"] = async (parte) => {
    if (ocupado) return;
    const r = { ...rascunho, ...parte };
    setRascunho(r);
    setOcupado(true);
    const perfil = { ramo: r.ramo.trim(), equipe: r.equipe, canais: r.canais, anotados: r.anotados, dor: r.dor, whatsapp: r.whatsapp };
    const documento = empresaDeSettings(organizacao.settings);
    const ok = passo === 3 ? await criarFunil(r.funil)
      : await agir(() => salvar.mutateAsync(passo > 0 ? { settings: { perfil } } : {
        nome: r.nome.trim(),
        settings: { currency: r.moeda, marca: r.marca, perfil, ...(r.whatsapp && !documento.telefone && { empresa: { ...documento, telefone: formatarTelefone(r.whatsapp) } }) },
      }), { erro: "Não deu para salvar" });
    setOcupado(false);
    setFalhou(!ok);
    if (ok) setPasso(passo === 2 && temFunil ? ULTIMO : passo + 1);
  };

  const concluir = async (destino?: string) => {
    aoFechar();
    if (!profile?.onboarding_completed) {
      await agir(() => gravar(supabase.from("profiles").update({ onboarding_completed: true }).eq("id", user!.id)), { erro: "Não deu para guardar a conclusão" });
      void refreshProfile();
    }
    if (destino) navigate(destino);
    else if (pedido) setParams((p) => { p.delete("configurar"); return p; }, { replace: true });
  };

  const podeFechar = pedido || passo === ULTIMO;
  // Sem nome a empresa não começa. Mas quem já usa o CRM, ou topou com um erro ao salvar, não fica preso aqui.
  const podeAdiar = passo > 0 || temFunil || falhou;
  const primeiroNome = profile?.name?.trim().split(" ")[0];
  const props: PassoProps = { rascunho, mudar, seguir: (parte) => void seguir(parte), voltar: () => setPasso((p) => p - 1), ocupado };
  return (
    <Dialog open onOpenChange={(aberto) => { if (!aberto && podeFechar) void concluir(); }}>
      <DialogContent className={cn("vx-boas-vindas p-0 sm:p-0", !podeFechar && "[&>.vx-overlay-close]:hidden")}>
        <div className="grid min-h-full shrink-0 lg:grid-cols-2">
          <div className="mx-auto flex w-full max-w-[46rem] flex-col px-5 pt-6 sm:px-12 sm:pt-9">
            <header className="flex min-h-10 items-center justify-between gap-4">
              <MarcaDaPlataforma className="!text-xl" />
              {!podeFechar && <Button type="button" variant="ghost" className="-mr-3.5 text-muted-foreground" onClick={() => (podeAdiar ? aoFechar() : void signOut())}>{podeAdiar ? "Responder depois" : "Sair"}</Button>}
            </header>
            <div role="progressbar" aria-label="Boas-vindas" aria-valuemin={1} aria-valuemax={TITULOS.length} aria-valuenow={passo + 1} aria-valuetext={`Passo ${passo + 1} de ${TITULOS.length}`} className="mt-5 grid grid-cols-5 gap-2">
              {TITULOS.map((_, i) => (
                <span key={i} className="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <span className={cn("block h-full origin-left rounded-full bg-primary-fill transition-transform duration-500 ease-out", i > passo && "scale-x-0")} />
                </span>
              ))}
            </div>
            {(passo === 0 || passo === ULTIMO) && <EtiquetaDaEmpresa rascunho={rascunho} />}
            <div key={passo} className="flex flex-1 flex-col pt-8 duration-300 animate-in fade-in-0 slide-in-from-right-4 motion-reduce:animate-none sm:pt-12">
              {passo === ULTIMO && <CheckCircle2 filled aria-hidden="true" className="-ml-1 mb-3 h-14 w-14 text-primary duration-500 animate-in zoom-in-50 motion-reduce:animate-none" />}
              <DialogTitle ref={titulo} tabIndex={-1} className="vx-titulo-tela tracking-tight outline-none sm:!text-4xl">{TITULOS[passo][0] || (primeiroNome ? `Boas-vindas, ${primeiroNome}` : "Boas-vindas")}</DialogTitle>
              <DialogDescription className="mb-8 mt-2 text-base">{TITULOS[passo][1]}</DialogDescription>
              {passo === 0 && <PassoDaEmpresa {...props} />}
              {passo === 1 && <PassoDoRamo {...props} />}
              {passo === 2 && <PassoDaRotina {...props} />}
              {passo === 3 && <PassoDoFunil {...props} />}
              {passo === ULTIMO && <PassoPronto perfil={rascunho} aoSair={(para) => void concluir(para)} />}
            </div>
          </div>
          <aside className="vx-vitrine sticky top-0 hidden h-dvh overflow-hidden lg:block"><Previa rascunho={rascunho} passo={passo} quem={primeiroNome} /></aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
