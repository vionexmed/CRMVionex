/**
 * A tela de Atividades: abas de prazo, filtros e o estado vazio.
 *
 * O pior defeito daqui era a tela se contradizer: "Nenhuma atividade encontrada, registre
 * uma ligação para começar o histórico" embaixo de uma aba que contava "Todas (10)". Aba,
 * lista e calendário leem a mesma função, e é ela que está testada abaixo.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  PRAZOS, ROTULO_DO_PRAZO, casaComBusca, contarPorGrupo, estaAtrasada, grupoDoPrazo,
  momentoNoCalendario, ordenarAtividades, passaNoPrazo,
} from "@/components/atividades/filtros";
import type { Activity } from "@/lib/api/activities";

const semComentarios = (s: string) =>
  s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
const TELA = semComentarios(readFileSync("src/pages/Activities.tsx", "utf8"));
const TABELA = semComentarios(readFileSync("src/components/atividades/TabelaDeAtividades.tsx", "utf8"));

/** Quarta-feira, 9 de setembro de 2026, 15h no fuso de quem usa. */
const AGORA = new Date(2026, 8, 9, 15, 0);
const em = (dia: number, hora = 10) => new Date(2026, 8, dia, hora).toISOString();
const atividade = (p: Partial<Activity>): Activity =>
  ({ id: "a", type: "call", title: "Ligação", due_date: null, completed_at: null, created_at: em(1), ...p }) as Activity;

describe("cada prazo traz o que o nome promete", () => {
  it.each([
    ["atrasadas", em(8), true],
    ["atrasadas", em(9, 14), true],
    ["atrasadas", em(9, 16), false],
    ["hoje", em(9, 0), true],
    ["hoje", em(10, 0), false],
    // A semana é de segunda (7) a domingo (13).
    ["semana", em(7, 0), true],
    ["semana", em(13, 23), true],
    ["semana", em(14, 0), false],
  ] as const)("%s com vencimento %s: %s", (prazo, due_date, esperado) => {
    expect(passaNoPrazo({ due_date, completed_at: null }, prazo, AGORA)).toBe(esperado);
  });

  it("no domingo, a semana ainda é a que começou na segunda", () => {
    expect(passaNoPrazo({ due_date: em(7), completed_at: null }, "semana", new Date(2026, 8, 13, 12))).toBe(true);
  });

  it("concluída só aparece no histórico", () => {
    const feita = { due_date: em(8), completed_at: em(8, 11) };
    expect(PRAZOS.filter((p) => passaNoPrazo(feita, p, AGORA))).toEqual(["concluidas", "todas"]);
    expect(estaAtrasada(feita, AGORA)).toBe(false);
  });

  it("sem prazo fica em Para fazer, nunca some", () => {
    expect(PRAZOS.filter((p) => passaNoPrazo({ due_date: null, completed_at: null }, p, AGORA))).toEqual(["fazer", "todas"]);
  });
});

describe("a lista abre no que falta fazer", () => {
  it("cada bloco diz quantas tem na lista inteira, e bloco vazio não aparece", () => {
    const lista = [
      atividade({ due_date: em(8) }), atividade({ due_date: em(7) }), atividade({ due_date: em(9, 18) }), atividade({ due_date: em(10) }), atividade({}),
    ];
    expect(contarPorGrupo(lista, AGORA)).toEqual({ atrasadas: 2, hoje: 1, amanha: 1, "sem-prazo": 1 });
  });

  it("o seletor oferece todas as visões, sem número ao lado", () => {
    expect([...PRAZOS].sort()).toEqual(Object.keys(ROTULO_DO_PRAZO).sort());
    expect(PRAZOS[0]).toBe("fazer");
    expect(TELA).not.toContain("VisoesDaLista");
  });
});

describe("ordem e agrupamento", () => {
  it("para fazer: vencimento mais próximo primeiro, sem prazo no fim", () => {
    const lista = [atividade({ id: "sem1" }), atividade({ id: "longe", due_date: em(20) }), atividade({ id: "sem2" }), atividade({ id: "perto", due_date: em(9) })];
    expect(ordenarAtividades(lista, "fazer").map((a) => a.id)).toEqual(["perto", "longe", "sem1", "sem2"]);
  });

  it("histórico: a mais recente primeiro, por quando aconteceu", () => {
    const lista = [
      atividade({ id: "velha", completed_at: em(2), due_date: em(30) }),
      atividade({ id: "nova", completed_at: em(8), due_date: em(1) }),
    ];
    expect(ordenarAtividades(lista, "concluidas").map((a) => a.id)).toEqual(["nova", "velha"]);
  });

  it("cada pendente cai num bloco só", () => {
    const grupo = (due_date: string | null) => grupoDoPrazo({ due_date, completed_at: null }, AGORA);
    expect([grupo(em(8)), grupo(em(9, 18)), grupo(em(10)), grupo(em(15)), grupo(null)])
      .toEqual(["atrasadas", "hoje", "amanha", "depois", "sem-prazo"]);
  });

  it("no calendário, vale o prazo e, sem ele, quando aconteceu", () => {
    expect(momentoNoCalendario(atividade({ due_date: em(5), completed_at: em(6) }))).toBe(em(5));
    expect(momentoNoCalendario(atividade({ completed_at: em(6) }))).toBe(em(6));
  });
});

describe("busca", () => {
  it("acha por palavras em qualquer ordem, sem ligar para acento", () => {
    expect(casaComBusca("joao ligar", "Ligar para confirmar", "João Medeiros")).toBe(true);
    expect(casaComBusca("maria", "Ligar", null, undefined)).toBe(false);
    expect(casaComBusca("   ", "qualquer")).toBe(true);
  });
});

describe("a tela", () => {
  it("diferencia não ter nada de não ter nada NESTE filtro", () => {
    expect(TELA).toContain("atividades.length === 0");
    expect(TELA.match(/<EmptyState/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("tipo e responsável saem num clique quando estão ativos", () => {
    expect(TELA).toContain("ATIVIDADE_TIPOS.map");
    expect(TELA.match(/<ChipDeFiltro/g)).toHaveLength(2);
  });

  it("o cabeçalho tem tantas colunas quanto o divisor de grupo ocupa", () => {
    const colunas = Number(TABELA.match(/const COLUNAS = (\d+)/)![1]);
    expect(TABELA.match(/<TableHead[ >]/g)).toHaveLength(colunas);
  });
});
