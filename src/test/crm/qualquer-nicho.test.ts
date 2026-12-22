/** O CRM serve a qualquer negócio: exemplo, segmento e modelo de funil não podem supor um ramo. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CADASTRO_FIELDS, ORIGIN_OPTIONS, temDadosDeSaude } from "@/lib/contact-options";
import { DEFAULT_INDUSTRIES } from "@/hooks/useIndustries";

const ler = (f: string) => readFileSync(f, "utf8");
const DE_SAUDE = /cl[ií]nica|hospital|m[eé]dic|ultrassom|laser|paciente|ondas de choque|fisioterap|likawave/i;

describe("serve a qualquer nicho", () => {
  it.each([
    "src/components/crm/ContactCreateModal.tsx",
    "src/components/crm/EmailComposeModal.tsx",
    "src/components/crm/CamposDaEmpresa.tsx",
    "src/components/crm/CSVImportModal.tsx",
    "src/components/atividades/FormularioDeAtividade.tsx",
    "src/components/negocios/FormularioDeNegocio.tsx",
    "src/components/orcamentos/ConstrutorDeOrcamento.tsx",
    "src/components/orcamentos/ModelosDeOrcamento.tsx",
    "src/components/produtos/FormularioDeProduto.tsx",
  ])("os exemplos de %s são neutros", (f) => {
    const exemplos = [...ler(f).matchAll(/(?:placeholder=|exemplo: )"([^"]+)"/g)].map((m) => m[1]);
    expect(exemplos.length).toBeGreaterThan(0);
    expect(exemplos.filter((e) => DE_SAUDE.test(e))).toEqual([]);
  });

  it("segmentos, origens e funis de fábrica também", () => {
    expect(DEFAULT_INDUSTRIES.filter((s) => DE_SAUDE.test(s))).toEqual([]);
    expect(ORIGIN_OPTIONS.filter((o) => DE_SAUDE.test(o.label))).toEqual([]);
    expect(ler("src/components/onboarding/PassoDoFunil.tsx")).not.toMatch(DE_SAUDE);
    expect(ler("index.html")).not.toMatch(/sa[uú]de/i);
  });

  it("todo campo de saúde do cadastro está marcado, para sair da planilha de quem não usa", () => {
    expect(CADASTRO_FIELDS.filter((f) => /paciente|CREFITO|choque|tratamento|equipamento/i.test(f.label) && !f.saude)).toEqual([]);
  });

  it("dado de saúde já gravado nunca some da ficha", () => {
    expect(temDadosDeSaude({ equipamento_atual: "BTL" })).toBe(true);
    expect(temDadosDeSaude({ usa_ondas_choque: false })).toBe(true);
    expect(temDadosDeSaude({ usa_ondas_choque: null, equipamento_atual: "" })).toBe(false);
    expect(ler("src/components/crm/ContactDrawer.tsx")).toContain("saude={saude || temDadosDeSaude(contact)}");
  });
});
