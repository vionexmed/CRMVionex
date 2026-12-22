/**
 * Os dados da aba "Atendimento" que não vêm de `sdr_metrics`: a meta de
 * resposta e o movimento por hora.
 *
 * Nenhum dos dois tem função SQL própria, e a migração nova não chega junto com o
 * frontend (ver CLAUDE.md, "Edge function precisa de deploy manual" -- vale para
 * migração também). Então cada um é derivado de tabela que já existe, com o
 * MESMO critério do número que acompanha:
 *
 *   meta de resposta  `organizations.settings.meta_resposta_min`, editada em
 *                     Configurações > Geral. Ausente = sem meta, e a tela não
 *                     inventa uma.
 *   por hora          mensagens de WhatsApp RECEBIDAS no período, pela hora
 *                     local. É a demanda: quando os leads escrevem.
 *
 * As chaves moram sob `sdr-metrics` para `invalidarPainel` e o botão de
 * atualizar alcançarem tudo junto com os cards.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrg } from "@/hooks/useOrg";
import { getSdrRanges, type SdrPeriod } from "@/hooks/useSdrMetrics";
import { buscarEmBlocos } from "@/lib/paginar";

const chave = (orgId: string, qual: string, ...resto: string[]) =>
  ["sdr-metrics", orgId, "atendimento", qual, ...resto] as const;

/** Lê a meta só se for inteiro positivo: qualquer outra coisa é "sem meta". */
export function lerMetaResposta(settings: unknown): number | null {
  if (!settings || typeof settings !== "object") return null;
  const v = (settings as Record<string, unknown>).meta_resposta_min;
  return typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null;
}

export function useMetaResposta() {
  const { orgId } = useOrg();
  return useQuery<number | null>({
    queryKey: chave(orgId ?? "", "meta"),
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organizations")
        .select("settings")
        .eq("id", orgId!)
        .maybeSingle();
      if (error) throw error;
      return lerMetaResposta(data?.settings);
    },
  });
}

/** Janela mínima do gráfico por hora: o expediente comercial. */
export const HORA_INICIO = 8;
export const HORA_FIM = 16;

/**
 * Conta por hora e decide a janela: o expediente, alargado para a hora fora
 * dele que tenha movimento de verdade (ao menos 1/5 do pico). Uma mensagem
 * solta às 3h não deve espremer as barras do dia; um plantão noturno cheio, sim.
 */
export function agruparPorHora(instantes: string[]): { hora: number; total: number }[] {
  const porHora = new Array<number>(24).fill(0);
  for (const s of instantes) {
    const h = new Date(s).getHours();
    if (!Number.isNaN(h)) porHora[h]++;
  }
  let ini = HORA_INICIO;
  let fim = HORA_FIM; // exclusivo: "16h" é o fim da última barra
  const pico = Math.max(...porHora);
  porHora.forEach((n, h) => {
    if (n === 0 || n <= pico / 5) return;
    ini = Math.min(ini, h);
    fim = Math.max(fim, h + 1);
  });
  return Array.from({ length: fim - ini }, (_, i) => ({ hora: ini + i, total: porHora[ini + i] }));
}

/**
 * Mensagens recebidas no período, por hora do dia.
 *
 * Lê a tabela, e não uma função agregada -- não existe uma. A consequência é
 * que conta o que a RLS deixa a pessoa ver; para o dono e o admin, é tudo.
 */
export function useMensagensPorHora(period: SdrPeriod) {
  const { orgId } = useOrg();
  return useQuery<{ hora: number; total: number }[]>({
    queryKey: chave(orgId ?? "", "por-hora", period),
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => {
      const { current } = getSdrRanges(period);
      const linhas = await buscarEmBlocos<{ created_at: string | null }>((de, ate) => {
        let q = supabase
          .from("whatsapp_messages")
          .select("created_at")
          .eq("org_id", orgId!)
          .eq("direction", "inbound");
        if (current.start) q = q.gte("created_at", current.start.toISOString());
        if (current.end) q = q.lt("created_at", current.end.toISOString());
        return q.order("created_at", { ascending: true }).range(de, ate);
      }, { teto: 20_000 });
      return agruparPorHora(linhas.map((l) => l.created_at).filter((s): s is string => !!s));
    },
  });
}
