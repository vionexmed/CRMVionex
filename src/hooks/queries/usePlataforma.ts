import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { plataformaApi, type EmpresaCliente } from "@/lib/api/plataforma";

const chave = (eu: string | undefined, ...resto: string[]) => ["plataforma", eu ?? "", ...resto];

export function useEmpresasClientes() {
  const { user } = useAuth();
  return useQuery({ queryKey: chave(user?.id, "empresas"), enabled: !!user, staleTime: 60_000, refetchOnWindowFocus: true, queryFn: plataformaApi.empresas });
}

export function useEmpresaCliente(id: string | undefined) {
  const { user } = useAuth();
  return useQuery({ queryKey: chave(user?.id, "empresa", id ?? ""), enabled: !!user && !!id, staleTime: 60_000, queryFn: () => plataformaApi.empresa(id!) });
}

export function useTamanhoDoBanco() {
  const { user } = useAuth();
  return useQuery({ queryKey: chave(user?.id, "banco"), enabled: !!user, retry: false, queryFn: plataformaApi.banco });
}

export function useAcessos(aberto: boolean) {
  const { user } = useAuth();
  return useQuery({ queryKey: chave(user?.id, "acessos"), enabled: !!user && aberto, queryFn: plataformaApi.acessos });
}

/** Dá ou tira acesso e recarrega a lista. */
export function useMudarAcesso(acao: "dar" | "tirar") {
  const { user } = useAuth();
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => (acao === "dar" ? plataformaApi.darAcesso(email) : plataformaApi.tirarAcesso(email)),
    onSuccess: () => cache.invalidateQueries({ queryKey: chave(user?.id, "acessos") }),
  });
}

export function useMedicaoDaPlataforma(aberto: boolean) {
  const { user } = useAuth();
  return useQuery({ queryKey: chave(user?.id, "medicao"), enabled: !!user && aberto, queryFn: plataformaApi.medicao });
}

export function useSalvarMedicao() {
  const { user } = useAuth();
  const cache = useQueryClient();
  return useMutation({ mutationFn: plataformaApi.medir, onSuccess: () => cache.invalidateQueries({ queryKey: chave(user?.id, "medicao") }) });
}

/** Grava e já mostra na lista. Se o banco recusar, volta ao que era. */
export function useMudarEmpresa() {
  const { user } = useAuth();
  const cache = useQueryClient();
  const lista = chave(user?.id, "empresas");
  return useMutation({
    mutationFn: ({ gravar }: { id: string; fica: Partial<EmpresaCliente>; gravar: () => Promise<unknown> }) => gravar(),
    onMutate: async ({ id, fica }) => {
      await cache.cancelQueries({ queryKey: lista });
      const antes = cache.getQueryData<EmpresaCliente[]>(lista);
      cache.setQueryData<EmpresaCliente[]>(lista, (todas) => todas?.map((e) => (e.id === id ? { ...e, ...fica } : e)));
      return { antes };
    },
    onError: (_e, _v, contexto) => { cache.setQueryData(lista, contexto?.antes); },
    onSettled: () => cache.invalidateQueries({ queryKey: chave(user?.id) }),
  });
}
