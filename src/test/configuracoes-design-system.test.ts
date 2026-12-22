import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { lerTokens } from "./tokens";
import { enderecoDaSecao, gruposVisiveis, GRUPOS_DE_SECOES, secaoAberta } from "@/components/settings/secoes";

const sem = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("Configurações", () => {
  it("lê os tokens do CSS, claro e escuro", () => {
    const { claro, escuro } = lerTokens(readFileSync("src/index.css", "utf8"));
    // A cor de destaque sai da rampa, que o tema troca inteira.
    expect(claro["--primary"]).toBe("var(--marca-80)");
    // Os grupos novos da paleta existem nos dois temas.
    for (const nome of ["--chart-8", "--pastel-8", "--pastel-8-fg", "--success-border", "--warning-fill", "--primary-hover"]) {
      expect(claro[nome], nome).toBeTruthy();
      expect(escuro[nome], nome).toBeTruthy();
    }
    expect(escuro["--background"]).not.toBe(claro["--background"]);
  });

  it("Perfil vale para todo papel; o que é da empresa, só para admin", () => {
    const doFuncionario = gruposVisiveis(false).flatMap((g) => g.secoes).map((x) => x.rotulo);
    expect(doFuncionario).toEqual(["Perfil", "Aparência", "Meu e-mail", "Equipe", "Sessões"]);
    // Endereço de admin colado por quem não é: cai no próprio perfil, não numa tela vazia.
    expect(secaoAberta("/settings", "pipelines", false).aba).toBe("profile");
    expect(secaoAberta("/settings", "pipelines", true).aba).toBe("pipelines");
  });

  it("todo endereço abre a seção que o gerou, e o apelido antigo continua", () => {
    for (const secao of GRUPOS_DE_SECOES.flatMap((g) => g.secoes)) {
      const [rota, busca] = enderecoDaSecao(secao).split("?aba=");
      expect(secaoAberta(rota, busca ?? null, true), secao.rotulo).toBe(secao);
    }
    expect(secaoAberta("/settings/integrations", "webhooks", true).aba).toBe("api");
  });

  it("Geral não repete o perfil pessoal", () => {
    expect(sem("src/components/settings/GeneralTab.tsx")).not.toContain("saveProfile");
  });

  it("a fonte é de verdade: localStorage, --font-ui e Inter sob demanda", () => {
    const t = sem("src/contexts/ThemeContext.tsx");
    expect(t).toContain('"vionex-font"');
    expect(t).toContain('setProperty("--font-ui"');
    expect(t).toContain("fonts.googleapis.com");
  });
});
