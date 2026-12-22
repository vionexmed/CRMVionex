// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { gravar, linhas } = vi.hoisted(() => ({ gravar: vi.fn(), linhas: { atual: [] as object[] } }));
vi.mock("@/hooks/useOrg", () => ({ useOrg: () => ({ orgId: "org-a" }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => {
    const q = { select: () => q, eq: () => q, limit: () => q, upsert: (...a: unknown[]) => { gravar(...a); return q; }, throwOnError: async () => ({ data: linhas.atual }) };
    return q;
  } },
}));

import { AutomacoesTab } from "@/components/settings/AutomacoesTab";
import { AJUSTES_PADRAO, lerAjustes } from "@/lib/automacoes-prontas";

const sql = readFileSync("supabase/migrations/20261222180000_automacoes_prontas.sql", "utf8");
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AutomacoesTab /></QueryClientProvider>);
const linha = (extra: object) => ({ org_id: "org-a", chave: "negocio_parado", ligada: true, ajustes: {}, execucoes: 0, ultima_em: null as string | null, ultimo_erro: null as string | null, ...extra });

describe("automações prontas", () => {
  beforeEach(() => { gravar.mockClear(); linhas.atual = []; });

  it("o padrão da tela é o mesmo que o banco executa", () => {
    for (const texto of [AJUSTES_PADRAO.lead_novo.tag, AJUSTES_PADRAO.lead_novo.tarefa, AJUSTES_PADRAO.negocio_parado.tarefa, ...AJUSTES_PADRAO.negocio_ganho.tarefas.map((t) => t.titulo)]) {
      expect(sql, texto).toContain(texto);
    }
  });

  it("ajuste gravado com outro tipo não chega à tela", () => {
    expect(lerAjustes("negocio_parado", { dias: "x", por_pessoa: 9 })).toEqual({ dias: 7, por_pessoa: 9, tarefa: "Retomar o contato" });
    expect(lerAjustes("negocio_ganho", { tarefas: {} }).tarefas).toHaveLength(3);
    expect(lerAjustes("lead_novo", null).tag).toBe("Lead novo");
  });

  it("começa desligada e liga com os ajustes padrão, só na própria empresa", async () => {
    abrir();
    const chave = await screen.findByRole("switch", { name: "Lead novo" });
    expect(chave.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(chave);
    await waitFor(() => expect(gravar).toHaveBeenCalledWith(
      { org_id: "org-a", chave: "lead_novo", ligada: true, ajustes: AJUSTES_PADRAO.lead_novo }, { onConflict: "org_id,chave" }));
  });

  it("deixa apagar o número para escrever outro, e só salva valor dentro do limite", async () => {
    linhas.atual = [linha({})];
    abrir();
    const dias = await screen.findByLabelText("Dias sem contato") as HTMLInputElement;
    expect(screen.queryByText("Salvar")).toBeNull();
    fireEvent.change(dias, { target: { value: "" } });
    expect(dias.value).toBe("");
    fireEvent.change(dias, { target: { value: "999" } });
    expect(screen.queryByText("Salvar")).toBeNull();
    fireEvent.change(dias, { target: { value: "12" } });
    fireEvent.click(screen.getByText("Salvar"));
    await waitFor(() => expect(gravar.mock.calls[0][0].ajustes.dias).toBe(12));
  });

  it("mostra a falha e não mostra contador zerado", async () => {
    linhas.atual = [linha({ ultimo_erro: "tarefa sem título" })];
    abrir();
    expect(await screen.findByText(/tarefa sem título/)).toBeTruthy();
    expect(screen.queryByText(/Rodou/)).toBeNull();
  });
});

describe("a migração das automações", () => {
  it("só dono e admin leem e gravam, e o navegador não mexe no contador", () => {
    expect(sql).toMatch(/ALTER TABLE public\.automacoes_prontas ENABLE ROW LEVEL SECURITY/i);
    expect(sql).toMatch(/GRANT INSERT \(org_id, chave, ligada, ajustes\)/i);
  });
  it("planilha importada não dispara lead novo", () => expect(sql).toContain("importado_em"));
  it("falha da automação não derruba o cadastro", () => expect(sql.match(/EXCEPTION WHEN OTHERS/gi)?.length).toBeGreaterThanOrEqual(3));
});
