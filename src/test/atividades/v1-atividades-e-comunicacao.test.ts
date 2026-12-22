/**
 * Atividades e comunicação no Visual 01: o que o redesenho não pode perder.
 * Leitura de arquivo, sem comentários (ver CLAUDE.md: teste de varredura que
 * lê comentário reprova a explicação da armadilha).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const sem = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const ler = (p: string) => sem(readFileSync(p, "utf8"));

const ATIV = ler("src/pages/Activities.tsx");
const TABELA = ler("src/components/atividades/TabelaDeAtividades.tsx");
// As três telas de canal viraram Atendimento (main): os contratos do V1 seguem
// valendo na tela única.
const CONV = ler("src/pages/Atendimento.tsx");
const MENSAGENS = ler("src/components/atendimento/Mensagens.tsx");
const LISTA = ler("src/components/atendimento/ListaDeConversas.tsx");
const INBOX = ler("src/pages/Inbox.tsx");
const SINO = ler("src/components/crm/NotificationBell.tsx");
const PALETA = ler("src/components/CommandPalette.tsx");

describe("Atividades", () => {
  it("mantém seleção em lote e conclusão separadas", () => {
    expect(TABELA).toContain("rotulo={`Selecionar ${a.title}`}");
    expect(TABELA).toContain("onConcluir(");
    for (const a of ["Concluir", "Adiar 1 dia", "Adiar 1 semana"]) expect(ATIV).toContain(a);
  });
  it("atraso é dito em dias e pintado com token", () => {
    expect(TABELA).toContain("textoDeAtraso(instante)");
    expect(TABELA).toContain("text-destructive");
  });
});

describe("Conversas", () => {
  it("preserva ?thread= e ?q=", () => {
    expect(CONV).toContain('parametros.get("thread")');
    expect(CONV).toContain('parametros.get("q")');
  });
  it("bolhas: saída no preenchimento de destaque, entrada em card com borda", () => {
    expect(MENSAGENS).toContain('"bg-primary-fill text-primary-foreground"');
    expect(MENSAGENS).toContain('"border border-border bg-card text-foreground"');
  });
  it("sem Avatar do shadcn: iniciais do V1", () => {
    expect(CONV + LISTA).not.toContain("AvatarFallback");
    expect(LISTA).toContain("<Iniciais");
  });
});

describe("E-mail, sino e busca", () => {
  it("nada de âmbar fixo nem cor derivada de hash na caixa de e-mail", () => {
    expect(INBOX).not.toMatch(/amber-\d/);
    expect(INBOX).not.toContain("senderColor");
  });
  it("sino: ponto de não lido na cor de destaque", () => {
    expect(SINO).toContain("bg-primary");
    expect(SINO).toContain("Não lido");
  });
  it("paleta mantém os nomes acessíveis e agrupa com rótulo em caixa normal (Fluent)", () => {
    expect(PALETA).toContain("Busca global");
    expect(PALETA).toContain("Resultados da busca");
    expect(PALETA).toContain("[&_[cmdk-group-heading]]:font-semibold");
    expect(PALETA).not.toContain("uppercase");
  });
});
