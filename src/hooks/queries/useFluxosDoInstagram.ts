import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { chamarFuncao } from "@/lib/api/funcoes";
import { lerFluxo, novoGatilho, type Config, type Fluxo, type Gatilho } from "@/lib/atendente";
import { gravar } from "@/lib/erro-supabase";

const area = "instagram-fluxos";
const chaves = {
  lista: (org: string) => [area, org] as const,
  um: (org: string, id: string) => [area, org, "um", id] as const,
  resumo: (org: string) => [area, org, "resumo"] as const,
  conta: (org: string) => [area, org, "conta"] as const,
  publicacoes: (org: string) => [area, org, "publicacoes"] as const,
};
const json = (v: unknown) => v as Json;

export type FluxoDoInstagram = { id: string; nome: string; ligado: boolean; fluxo: Fluxo; gatilho: Gatilho; ultimo_erro: string | null };
export type Publicacao = { id: string; legenda: string; foto: string | null; tipo: string };

const COLUNAS = "id, nome, ligado, fluxo, ultimo_erro";
const ler = (f: { id: string; nome: string; ligado: boolean; fluxo: Json; ultimo_erro: string | null }): FluxoDoInstagram => {
  const fluxo = lerFluxo(f.fluxo), gatilho = fluxo.gatilho ?? novoGatilho("direct");
  return { ...f, fluxo: { ...fluxo, gatilho }, gatilho };
};

/** Os fluxos da empresa, do mais antigo ao mais novo: é essa a ordem que desempata. Só quem administra lê. */
export function useFluxosDoInstagram() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.lista(orgId ?? ""), enabled: !!orgId,
    queryFn: async () => ((await supabase.from("instagram_fluxos").select(COLUNAS).eq("org_id", orgId!).order("created_at", { ascending: true }).throwOnError()).data ?? []).map(ler),
  });
}

/** Um fluxo, ou nulo se foi excluído. Vindo da lista, abre com o que ela já trouxe. */
export function useFluxoDoInstagram(id: string) {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  const daLista = () => cache.getQueryState<FluxoDoInstagram[]>(chaves.lista(orgId ?? ""));
  return useQuery({
    queryKey: chaves.um(orgId ?? "", id), enabled: !!orgId,
    initialData: () => daLista()?.data?.find((f) => f.id === id), initialDataUpdatedAt: () => daLista()?.dataUpdatedAt,
    queryFn: async () => { const { data } = await supabase.from("instagram_fluxos").select(COLUNAS).eq("org_id", orgId!).eq("id", id).maybeSingle().throwOnError(); return data && ler(data); },
  });
}

/** Quantas vezes cada um começou em 30 dias, e quantas pessoas responderam. */
export function useResumoDosFluxos() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.resumo(orgId ?? ""), enabled: !!orgId, staleTime: 60_000,
    queryFn: async () => Object.fromEntries(((await supabase.rpc("resumo_dos_fluxos_do_instagram", { _org_id: orgId! }).throwOnError()).data ?? []).map((r) => [r.fluxo_id, r])),
  });
}

/** A conta ligada, ou nulo. `le_comentarios` falso: foi conectada antes de o CRM pedir essa permissão. */
export function useContaDoInstagram() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.conta(orgId ?? ""), enabled: !!orgId, staleTime: 60_000,
    queryFn: async () => (await supabase.from("instagram_connections").select("username, le_comentarios, ultimo_erro").eq("org_id", orgId!).eq("is_active", true).order("connected_at", { ascending: true }).limit(1).maybeSingle().throwOnError()).data,
  });
}

export function usePublicacoesDoInstagram() {
  const { orgId } = useOrg();
  return useQuery({
    queryKey: chaves.publicacoes(orgId ?? ""), enabled: !!orgId, staleTime: 10 * 60_000, retry: false,
    queryFn: async () => (await chamarFuncao<{ publicacoes: Publicacao[] }>("atendente", { acao: "publicacoes" })).publicacoes,
  });
}

export function useCriarFluxoDoInstagram() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (f: { nome: string; fluxo: Fluxo }) => (await supabase.from("instagram_fluxos").insert({ org_id: orgId!, nome: f.nome, fluxo: json(f.fluxo) }).select("id").single().throwOnError()).data!.id,
    onSuccess: () => cache.invalidateQueries({ queryKey: chaves.lista(orgId!), exact: true }),
  });
}

/** Horário, IA e equipe são da empresa, e não de um fluxo: `ajustes` grava os que valem para os dois canais. */
export type AjustesComuns = Pick<Config, "fuso" | "horario" | "recomecar_horas" | "ia" | "equipe">;
export function useSalvarFluxoDoInstagram() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, fluxo, ajustes, ...m }: { id: string; nome?: string; ligado?: boolean; fluxo?: Fluxo; ajustes?: { doWhatsApp: Config; novos: AjustesComuns } }) => {
      // Sem `ligado`: mexer no horário por aqui não pode ligar o fluxo do WhatsApp.
      if (ajustes) await supabase.from("atendentes").upsert({ org_id: orgId!, config: json({ ...ajustes.doWhatsApp, ...ajustes.novos }) }, { onConflict: "org_id" }).throwOnError();
      // `single`: outra pessoa pode ter excluído o fluxo, e gravar em nada não pode virar "salvo".
      await gravar(supabase.from("instagram_fluxos").update({ ...m, ...(fluxo ? { fluxo: json(fluxo) } : {}) }).eq("id", id).select("id").single());
    },
    onSettled: (_d, _e, { id }) => Promise.all([cache.invalidateQueries({ queryKey: ["atendente", orgId!] }), cache.invalidateQueries({ queryKey: chaves.lista(orgId!), exact: true }), cache.invalidateQueries({ queryKey: chaves.um(orgId!, id) })]),
  });
}

export function useExcluirFluxoDoInstagram() {
  const { orgId } = useOrg();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => gravar(supabase.from("instagram_fluxos").delete().eq("id", id)),
    onSettled: () => cache.invalidateQueries({ queryKey: chaves.lista(orgId!), exact: true }),
  });
}
