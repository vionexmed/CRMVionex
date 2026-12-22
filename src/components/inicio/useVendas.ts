import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { buscarEmBlocos } from "@/lib/paginar";

/** Do começo do ano passado em diante: cobre os doze meses do gráfico e a comparação do ano. */
const desde = () => `${new Date().getFullYear() - 1}-01-01`;

const ABERTOS = `id, title, value, currency, stage_id, owner_id, close_date, probability, etapa_desde,
  contact:contacts!deals_contact_id_fkey(first_name, last_name),
  company:companies!deals_company_id_fkey(name)`;

/** Os negócios da empresa que o Início resume. A chave mora sob `sdr-metrics`, que toda gravação já invalida. */
export function useVendas() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: ["sdr-metrics", orgId ?? "", "inicio", "vendas"],
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => {
      const [abertos, fechados] = await Promise.all([
        buscarEmBlocos((de, ate) => supabase.from("deals").select(ABERTOS).eq("org_id", orgId!).eq("status", "open").order("id").range(de, ate)),
        buscarEmBlocos((de, ate) => supabase.from("deals").select("id, value, status, close_date, owner_id").eq("org_id", orgId!)
          .in("status", ["won", "lost"]).gte("close_date", desde()).order("id").range(de, ate)),
      ]);
      return { abertos, fechados };
    },
  });
}

export type Vendas = NonNullable<ReturnType<typeof useVendas>["data"]>;
export type NegocioAberto = Vendas["abertos"][number];
