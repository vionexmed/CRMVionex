import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CORES_DE_TAG, corDaTag } from "@/components/clientes/cor-da-tag";

const ler = (f: string) => readFileSync(f, "utf8");

describe("tags dos contatos", () => {
  it("a mesma tag tem sempre a mesma cor, e cor desconhecida não vira estilo", () => {
    expect(corDaTag({ name: "VIP", color: null })).toBe(corDaTag({ name: "VIP", color: "url(x)" }));
    expect(corDaTag({ name: "VIP", color: "3" })).toBe("hsl(var(--chart-3))");
  });
  it("todas as cores existem no tema", () => {
    for (const c of CORES_DE_TAG) expect(ler("src/index.css")).toContain(`--chart-${c}:`);
  });
  it("filtrar por tag usa a visão, também em Exportar", () => {
    expect(ler("src/lib/api/contacts.ts")).toContain("!!params.semResposta || !!params.tagId");
    expect(ler("src/components/clientes/filtros-de-contatos.ts")).toContain('tagId: "tag"');
  });
  it("aparece na ficha, na lista e no cartão do funil", () => {
    expect(ler("src/components/crm/ContactDrawer.tsx")).toContain("<TagsDoContato");
    expect(ler("src/pages/Contacts.tsx")).toContain("<TagsEmLinha");
    expect(ler("src/components/crm/DealsKanban.tsx")).toContain("<TagsEmLinha");
  });
});
