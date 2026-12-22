import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";

export type Fala = { quem: "equipe" | "cliente"; inicio: number; texto: string };
export type ResumoDaLigacao = { resumo: string; pontos: string[]; proxima_tarefa: { titulo: string; em_dias: number } | null };

export const ligacoesKey = (orgId: string) => ["ligacoes", orgId] as const;
export const telefoneKey = (orgId: string) => ["telefone", orgId] as const;

/** O telefone da empresa. Colunas por nome: a conta da operadora não é legível no navegador. */
export function useTelefone() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: telefoneKey(orgId ?? ""), enabled: !!orgId, retry: false,
    queryFn: async () => (await supabase.from("telefonia_contas")
      .select("ligada, numero, gravar, avisar, transcreve, resume").eq("org_id", orgId!).maybeSingle().throwOnError()).data,
  });
}

/** Depois disso, o aviso que faltava não vem mais: a tela oferece tentar de novo. */
const DESISTIR = 30 * 60_000;
export const trabalhando = (l: { etapa: string; etapa_em: string }) =>
  ["gravando", "transcrevendo", "resumindo"].includes(l.etapa) && Date.now() - Date.parse(l.etapa_em) < DESISTIR;

/** As ligações de um contato. Enquanto o áudio, a transcrição ou o resumo não chegam, pergunta de novo. */
export function useLigacoesDoContato(contactId: string | null | undefined, ligado = true) {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: [...ligacoesKey(orgId ?? ""), contactId], enabled: !!orgId && !!contactId && ligado, retry: false,
    queryFn: async () => (await supabase.from("ligacoes")
      .select("id, activity_id, estado, duracao_s, etapa, etapa_em, erro, gravacao, transcricao, resumo")
      .eq("contact_id", contactId!).order("created_at", { ascending: false }).limit(200).throwOnError()).data ?? [],
    refetchInterval: (q) => (q.state.data?.some(trabalhando) ? 4000 : false),
  });
}
