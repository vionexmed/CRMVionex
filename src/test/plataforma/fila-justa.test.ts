import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emParalelo, emSegundoPlano, enquantoHouver } from "../../../supabase/functions/_shared/fila";

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("o que roda sozinho atende muitas empresas", () => {
  it("várias por vez, sem passar do combinado, e a que falha não derruba as outras", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let agora = 0, pico = 0; const feitos: number[] = [];
    await emParalelo(Array.from({ length: 20 }, (_, i) => i), 4, async (i) => {
      pico = Math.max(pico, ++agora); await espera(1); agora--;
      if (i === 3) throw new Error("caiu");
      feitos.push(i);
    });
    expect(pico).toBe(4);
    expect(feitos).toHaveLength(19);
  });
  it("para quando a fila acaba, no máximo ou na hora marcada", async () => {
    const fila = [[1, 2], [3], []];
    expect(await enquantoHouver({ pegar: async () => fila.shift() ?? [], fazer: async () => {}, quantos: 2, segundos: 5, maximo: 99 })).toBe(3);
    const sempre = vi.fn(async () => [1, 2]);
    expect(await enquantoHouver({ pegar: sempre, fazer: async () => {}, quantos: 2, segundos: 5, maximo: 4 })).toBe(4);
    expect(await enquantoHouver({ pegar: sempre, fazer: async () => {}, quantos: 2, segundos: 0, maximo: 4 })).toBe(0);
  });
  it("responde já e segue trabalhando, sem erro solto", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const waitUntil = vi.fn(); vi.stubGlobal("EdgeRuntime", { waitUntil });
    await emSegundoPlano(new Promise(() => {}));
    expect(waitUntil).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
    await expect(emSegundoPlano(Promise.reject(new Error("x")))).resolves.toBeUndefined();
  });
  it("nenhuma função do relógio passa pelas empresas uma a uma", () => {
    for (const f of ["gmail-sync", "process-automation", "atendente", "slack-daily-summary"]) {
      const src = readFileSync(`supabase/functions/${f}/index.ts`, "utf8");
      expect(src, f).toMatch(/enquantoHouver\(|emParalelo\(orgs/);
      expect(src, f).toContain("emSegundoPlano(");
      expect(src, f).not.toMatch(/from\("organizations"\)\.select\("id, name"\);/);
    }
  });
});

it("o relatório lê as mensagens uma vez só, e não uma vez por contato", () => {
  // Com 4 mil contatos e 40 mil mensagens no mês, uma subconsulta por contato levava 20 segundos, e o Supabase corta em 8.
  // Os números são conferidos no banco; aqui, que a troca alcança o texto que está lá.
  const motor = readFileSync("supabase/migrations/20261222120000_motor_das_metricas.sql", "utf8");
  const lento = /\(SELECT min\(w\.created_at\) FROM wa w\s+WHERE w\.contact_id = k\.contact_id\s+AND w\.direction = '(\w+)'\s+AND w\.created_at > (k\.\w+)\)/g;
  expect(motor.match(lento)).toHaveLength(3);
  expect(motor.replace(lento, "")).not.toContain("SELECT min(w.created_at) FROM wa w");
  expect(readFileSync("supabase/migrations/20261227100000_muitas_empresas.sql", "utf8")).toContain("JOIN wa w ON w.contact_id = k.contact_id");
});
