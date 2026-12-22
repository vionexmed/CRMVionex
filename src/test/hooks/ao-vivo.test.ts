// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const canal = vi.hoisted(() => ({ avisar: (() => {}) as () => void, removidos: 0 }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    channel: () => {
      const c = { on: (_t: string, _f: unknown, cb: () => void) => { canal.avisar = cb; return c; }, subscribe: () => c };
      return c;
    },
    removeChannel: () => { canal.removidos++; return Promise.resolve("ok"); },
  },
}));

import { ESPERA_MS, TETO_MS, useAoVivo } from "@/hooks/useAoVivo";

const segundoPlano = (v: boolean) => Object.defineProperty(document, "hidden", { configurable: true, value: v });

describe("tempo real das listas", () => {
  beforeEach(() => { vi.useFakeTimers(); segundoPlano(false); });
  afterEach(() => { vi.useRealTimers(); segundoPlano(false); });

  it("uma importação de 900 linhas relê uma vez, e não 900", () => {
    const reler = vi.fn();
    renderHook(() => useAoVivo("deals", "o1", reler));
    act(() => { for (let i = 0; i < 900; i++) canal.avisar(); });
    expect(reler).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(ESPERA_MS); });
    expect(reler).toHaveBeenCalledTimes(1);
  });

  it("numa rajada sem pausa, relê ao menos a cada teto", () => {
    const reler = vi.fn();
    renderHook(() => useAoVivo("deals", "o1", reler));
    act(() => { for (let t = 0; t < TETO_MS * 2; t += 100) { canal.avisar(); vi.advanceTimersByTime(100); } });
    expect(reler.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(reler.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("aba escondida espera a pessoa voltar", () => {
    const reler = vi.fn();
    renderHook(() => useAoVivo("deals", "o1", reler));
    segundoPlano(true);
    act(() => { canal.avisar(); vi.advanceTimersByTime(60_000); });
    expect(reler).not.toHaveBeenCalled();
    segundoPlano(false);
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(reler).toHaveBeenCalledTimes(1);
  });
});
