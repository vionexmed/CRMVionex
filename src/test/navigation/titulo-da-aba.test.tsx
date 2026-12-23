// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { comMarca, nomeDaPagina, useTituloDaAba } from "@/lib/titulo-da-aba";

const Pagina = ({ nome, marca }: { nome?: string; marca?: string }): null => { useTituloDaAba(nome, marca); return null; };

describe("título da aba do navegador", () => {
  afterEach(cleanup);
  it.each([
    ["/", "", "Entrar"], ["/dashboard", "", "Início"], ["/deals", "?visao=list", "Pipeline"], ["/deals/1", "", "Negócio"], ["/contacts/", "?estagio=lead", "Contatos"],
    ["/inbox", "", "Caixa de e-mail"], ["/atendimento", "", "Atendimento"], ["/atendimento/fluxo", "", "Fluxo automático"], ["/atendimento/fluxo/instagram", "", "Fluxos do Instagram"], ["/atendimento/fluxo/instagram/1", "", "Fluxo do Instagram"], ["/team", "", "Equipe"],
    ["/settings", "?aba=pipelines", "Funis e etapas"], ["/settings/integrations", "?aba=webhooks", "API e webhooks"], ["/o/abc", "", "Orçamento"], ["/nada", "", "Página não encontrada"],
  ])("%s%s é “%s”", (rota, busca, nome) => expect(nomeDaPagina(rota, busca, true)).toBe(nome));
  it("toda rota do App tem nome", () => {
    const app = readFileSync("src/App.tsx", "utf8");
    const rotas = [...app.matchAll(/<Route path="(\/[^"*]*)" element=\{(?!<Navigate|<LegacyChannelRedirect)/g)].map((m) => m[1].replace(/:\w+/, "x"));
    expect(rotas.length).toBeGreaterThan(15);
    expect(rotas.filter((r) => nomeDaPagina(r, "", true) === "Página não encontrada")).toEqual([]);
  });
  it("o nome do negócio entra quando chega e sai com a página", () => {
    document.title = comMarca("Negócio");
    const { rerender, unmount } = render(<Pagina />);
    expect(document.title).toBe("Negócio · IA BRAZIL");
    rerender(<Pagina nome="Reforma" />); expect(document.title).toBe("Reforma · IA BRAZIL");
    rerender(<Pagina nome="Orçamento 7" marca="Loja" />); expect(document.title).toBe("Orçamento 7 · Loja");
    unmount(); expect(document.title).toBe("Negócio · IA BRAZIL");
  });
  it("a página que sai atrasada não apaga o título da seguinte", () => {
    const { unmount } = render(<Pagina nome="Reforma" />);
    document.title = "Contatos · IA BRAZIL";
    unmount(); expect(document.title).toBe("Contatos · IA BRAZIL");
  });
});
