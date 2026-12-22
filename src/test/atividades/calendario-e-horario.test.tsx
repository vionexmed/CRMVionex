// @vitest-environment jsdom
/** O horário que se grava, o calendário e o "concluir" que responde na hora. */
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const update = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "g" }) }));
vi.mock("@/lib/api/activities", () => ({ activitiesApi: { update } }));
import { diasDoMes } from "@/components/atividades/CalendarioDeAtividades";
import { useUpdateActivity } from "@/hooks/queries/useActivities";
import { chaveDoDia, paraCampoDeDataHora } from "@/lib/formato";

describe("horário", () => {
  /** Cortar o texto do banco punha a hora de UTC no campo: abrir e salvar mudava o horário em 3 h. */
  it("abrir e salvar sem mexer devolve o mesmo instante", () => {
    for (const iso of ["2026-12-22T17:30:00.000Z", "2026-01-01T02:00:00.000Z"]) {
      expect(new Date(paraCampoDeDataHora(iso)).toISOString()).toBe(iso);
    }
    expect(paraCampoDeDataHora("não é data")).toBe("");
  });
});

describe("calendário", () => {
  it.each([[2026, 1, 28], [2026, 11, 35], [2026, 7, 42]])("%d/%d (mês a partir de 0): %d casas, de domingo a sábado", (ano, mes, casas) => {
    const dias = diasDoMes(ano, mes);
    expect(dias).toHaveLength(casas);
    expect([dias[0].getDay(), dias[dias.length - 1].getDay()]).toEqual([0, 6]);
    const chaves = dias.map(chaveDoDia);
    expect(new Set(chaves).size).toBe(casas);
    for (let d = 1; d <= new Date(ano, mes + 1, 0).getDate(); d++) expect(chaves).toContain(chaveDoDia(new Date(ano, mes, d)));
  });
});

describe("concluir", () => {
  it("aparece na hora e volta atrás se o banco recusar", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const chave = ["activities", "g", "todas"];
    qc.setQueryData(chave, [{ id: "a", completed_at: null }, { id: "b", completed_at: null }]);
    let recusar!: (e: unknown) => void;
    update.mockReturnValue(new Promise((_, r) => { recusar = r; }));
    const { result } = renderHook(() => useUpdateActivity(), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>,
    });
    result.current.mutate({ id: "a", activity: { completed_at: "2026-12-22T10:00:00Z" } }, { onError: () => {} });
    const lista = () => qc.getQueryData<{ id: string; completed_at: string | null }[]>(chave)!;
    await waitFor(() => expect(lista()[0].completed_at).toBe("2026-12-22T10:00:00Z"));
    expect(lista()[1].completed_at).toBeNull();
    recusar({ message: "não" });
    await waitFor(() => expect(lista()[0].completed_at).toBeNull());
  });
});
