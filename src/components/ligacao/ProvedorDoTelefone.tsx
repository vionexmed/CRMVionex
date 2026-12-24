import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Call, Device } from "@twilio/voice-sdk";
import { juntarFala, ouvirAoVivo, type FalaAoVivo } from "@/components/ligacao/ao-vivo";
import { BarraDaLigacao } from "@/components/ligacao/BarraDaLigacao";
import { TelaDaLigacao } from "@/components/ligacao/TelaDaLigacao";
import { ContextoDoTelefone, motivoDaFalha, relogio, type EstadoDaChamada, type PedidoDeLigacao } from "@/components/ligacao/telefone";
import { avisar } from "@/components/padrao/avisar";
import { invalidarAtividadeENegocios } from "@/hooks/queries/useActivities";
import { contactsKeys } from "@/hooks/queries/useContacts";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { ligacoesKey, useTelefone } from "@/hooks/queries/useLigacoes";
import { useOrg } from "@/hooks/useOrg";
import { toast } from "@/hooks/use-toast";
import { chamarFuncao } from "@/lib/api/funcoes";

type LigacaoViva = { call?: Call; device?: Device; parar?: () => void; encerrada: boolean };

/**
 * O telefone do CRM. Mora acima das páginas: trocar de tela no meio da conversa não a derruba.
 * O SDK da operadora só é baixado na primeira ligação.
 */
export function ProvedorDoTelefone({ children }: { children: ReactNode }) {
  const { orgId } = useOrg();
  const { data: conta } = useTelefone();
  const desligado = useRecursoDesligado("ligacao");
  const cache = useQueryClient();
  const [chamada, setChamada] = useState<EstadoDaChamada | null>(null);
  const [falas, setFalas] = useState<FalaAoVivo[]>([]);
  const [grande, setGrande] = useState(true);
  const vozes = useRef({ eu: 0, outro: 0 });
  const viva = useRef<LigacaoViva | null>(null);

  const ligar = useCallback(async ({ contato, negocio, nome }: PedidoDeLigacao) => {
    if (viva.current) { avisar({ titulo: "Termine a ligação atual primeiro" }); return; }
    const esta: LigacaoViva = { encerrada: false };
    viva.current = esta;
    setChamada({ nome, fase: "preparando", mudo: false, gravando: false });
    setFalas([]);
    setGrande(true);
    let atendeu = 0;

    const terminar = (erro?: unknown) => {
      if (viva.current !== esta) return;
      viva.current = null;
      setChamada(null);
      esta.parar?.();
      vozes.current = { eu: 0, outro: 0 };
      // Destruir já na saída cortava o próprio "desligar" que ainda ia para a operadora.
      window.setTimeout(() => esta.device?.destroy(), 1000);
      if (erro) toast({ title: "Não deu para ligar", description: motivoDaFalha(erro), variant: "destructive" });
      else if (atendeu) avisar({ titulo: "Ligação encerrada", detalhe: `${relogio((Date.now() - atendeu) / 1000)} com ${nome}` });
      else if (!esta.encerrada) avisar({ titulo: "A ligação não foi atendida", detalhe: nome });
      // O registro chega pela operadora, segundos depois de desligar.
      for (const espera of [1500, 5000, 12000]) window.setTimeout(() => {
        void cache.invalidateQueries({ queryKey: ligacoesKey(orgId ?? "") });
        void cache.invalidateQueries({ queryKey: contactsKeys.all(orgId ?? "") });
        invalidarAtividadeENegocios(cache, orgId);
      }, espera);
    };

    try {
      const [pedido, { Device }] = await Promise.all([
        chamarFuncao<{ ligacao: string; acesso: string; gravando: boolean; ao_vivo: string | null }>("ligacao", { contato, negocio }),
        import("@twilio/voice-sdk"),
      ]);
      if (esta.encerrada) return terminar();
      esta.device = new Device(pedido.acesso, { edge: ["sao-paulo", "ashburn"], logLevel: "error" });
      esta.device.on("error", terminar);
      esta.call = await esta.device.connect({ params: { ligacao: pedido.ligacao } });
      if (esta.encerrada) { esta.call.disconnect(); return terminar(); }
      setChamada((c) => c && { ...c, fase: "chamando" });
      esta.call.on("accept", () => {
        atendeu = Date.now();
        setChamada((c) => c && { ...c, fase: "falando", desde: atendeu, gravando: pedido.gravando });
        const eu = esta.call?.getLocalStream(), outro = esta.call?.getRemoteStream();
        if (pedido.ao_vivo && eu && outro) try {
          esta.parar = ouvirAoVivo({ acesso: pedido.ao_vivo, eu, outro, aoChegar: (r) => setFalas((f) => juntarFala(f, r)) });
        } catch { /* navegador sem suporte: a ligação segue sem legenda */ }
      });
      esta.call.on("volume", (eu: number, outro: number) => { vozes.current = { eu, outro }; });
      esta.call.on("disconnect", () => terminar());
      esta.call.on("cancel", () => terminar());
      esta.call.on("error", terminar);
    } catch (e) {
      terminar(esta.encerrada ? undefined : e);
    }
  }, [cache, orgId]);

  const emLigacao = !!chamada;
  useEffect(() => {
    if (!emLigacao) return;
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [emLigacao]);
  // Sair da conta desmonta a casca: a conversa não pode continuar sem ninguém vendo.
  useEffect(() => () => { viva.current?.parar?.(); viva.current?.call?.disconnect(); viva.current?.device?.destroy(); viva.current = null; }, []);

  const acoes = {
    onMudo: () => {
      if (!chamada) return;
      viva.current?.call?.mute(!chamada.mudo);
      setChamada({ ...chamada, mudo: !chamada.mudo });
    },
    onTecla: (t: string) => viva.current?.call?.sendDigits(t),
    onDesligar: () => {
      const esta = viva.current;
      if (!esta) return;
      esta.encerrada = true;
      if (esta.call) esta.call.disconnect();
      else setChamada(null);
    },
  };

  return (
    <ContextoDoTelefone.Provider value={conta?.ligada && !desligado ? ligar : null}>
      {children}
      {chamada && <TelaDaLigacao chamada={chamada} vozes={vozes} falas={falas} aberta={grande} onMinimizar={() => setGrande(false)} {...acoes} />}
      {chamada && !grande && <BarraDaLigacao chamada={chamada} vozes={vozes} onAbrir={() => setGrande(true)} {...acoes} />}
    </ContextoDoTelefone.Provider>
  );
}
