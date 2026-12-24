// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { faltaNoCadastro, linksDeContato, motivoDeContato, novasPorMes, quemPrecisaDeContato, quemSao, semCadastro } from "@/components/plataforma/clientes";
import type { EmpresaCliente } from "@/lib/api/plataforma";
import { empresaVazia } from "@/lib/empresa-documento";
import { SEM_MARCA } from "@/lib/marca-da-empresa";
import { PERFIL_VAZIO, SEM_NOME } from "@/lib/perfil-da-empresa";

const AGORA = Date.parse("2026-12-20T12:00:00Z"), ha = (dias: number) => new Date(AGORA - dias * 86_400_000).toISOString();
const completo = { ramo: "Comércio", equipe: "2 a 5", canais: ["WhatsApp"], anotados: "Planilha", dor: "Cliente esquecido", whatsapp: "+5511987654321" };
const cadastro = (perfil = completo) => ({ marca: SEM_MARCA, moeda: "BRL", perfil, documento: empresaVazia() });
const empresa = (mais: Partial<EmpresaCliente> = {}): EmpresaCliente => ({
  id: "a", nome: "Loja Azul", criada_em: ha(90), dono_nome: "Ana Lima", dono_email: "ana@empresa.com", pessoas: 2, ultimo_acesso: ha(1), contatos: 10, negocios: 1, mensagens: 5, conexoes: ["whatsapp"],
  bloqueada: false, recado: "", desligados: [], ia: false, limite_sugestoes: 1000, limite_agente: 300, usou_sugestoes: 0, usou_agente: 0, cadastro: cadastro(), ...mais,
});

describe("o cadastro", () => {
  it("diz o que falta, e não acusa quem o banco ainda não sabe informar", () => {
    expect(faltaNoCadastro(empresa())).toEqual([]);
    expect(faltaNoCadastro(empresa({ nome: SEM_NOME, cadastro: cadastro({ ...completo, canais: [], whatsapp: "" }) }))).toEqual(["nome", "WhatsApp", "por onde os clientes chegam"]);
    expect(faltaNoCadastro(empresa({ cadastro: undefined }))).toEqual([]);
    expect(semCadastro(empresa({ cadastro: undefined }))).toBe(false);
    expect(semCadastro(empresa({ cadastro: cadastro(PERFIL_VAZIO) }))).toBe(true);
  });
  it("o pedido vai por WhatsApp quando há número, e por e-mail quando não há", () => {
    expect(decodeURIComponent(linksDeContato(empresa(), true).whatsapp!)).toMatch(/^https:\/\/wa\.me\/5511987654321\?text=Oi, Ana! .*\/setup$/);
    expect(linksDeContato(empresa({ cadastro: cadastro(PERFIL_VAZIO) })).whatsapp).toBeUndefined();
    expect(linksDeContato(empresa())).toMatchObject({ email: "mailto:ana@empresa.com" });
  });
});

describe("quem vale chamar", () => {
  const motivo = (mais: Partial<EmpresaCliente>) => motivoDeContato(empresa(mais), AGORA)?.motivo ?? null;
  it("um motivo por empresa, e nenhum para quem vai bem ou está bloqueado", () => {
    expect(motivo({})).toBeNull();
    expect(motivo({ bloqueada: true, ultimo_acesso: ha(20) })).toBeNull();
    expect(motivo({ ultimo_acesso: null as unknown as string })).toBe("Criou a conta e nunca entrou");
    expect(motivo({ ultimo_acesso: ha(12) })).toBe("Ninguém entra há 12 dias");
    expect(motivo({ ultimo_acesso: ha(200) })).toBeNull();
    expect(motivo({ criada_em: ha(5), conexoes: [] })).toBe("Ainda não conectou nenhum canal");
    expect(motivo({ criada_em: ha(5), cadastro: cadastro(PERFIL_VAZIO) })).toMatch(/não preencheu o cadastro$/);
    expect(motivo({ ia: true, usou_agente: 290 })).toBe("Usou 96% da IA deste mês");
  });
  it("o que mais pesa vem primeiro", () => {
    const fila = quemPrecisaDeContato([empresa({ id: "parada", ultimo_acesso: ha(9) }), empresa({ id: "ia", ia: true, usou_sugestoes: 990 }), empresa({ id: "bem" })], AGORA);
    expect(fila.map((f) => f.empresa.id)).toEqual(["ia", "parada"]);
  });
});

describe("os números juntos", () => {
  it("o mês sem ninguém continua no gráfico, e o ano vira", () => {
    const meses = novasPorMes([{ criada_em: "2027-01-05T12:00:00Z" }, { criada_em: "2026-11-10T12:00:00Z" }, { criada_em: "2025-01-05T12:00:00Z" }], 4, new Date("2027-01-20T12:00:00Z"));
    expect(meses.map((m) => [m.mes, m.novas])).toEqual([["out", 0], ["nov", 1], ["dez", 0], ["jan", 1]]);
  });
  it("conta cada canal de quem usa vários, e deixa de fora quem não respondeu", () => {
    const todas = [empresa({ cadastro: cadastro({ ...completo, canais: ["WhatsApp", "Site"] }) }), empresa(), empresa({ cadastro: cadastro(PERFIL_VAZIO) }), empresa({ cadastro: undefined })];
    expect(quemSao(todas, "canais")).toEqual([{ nome: "WhatsApp", valor: 2 }, { nome: "Site", valor: 1 }]);
    expect(quemSao(todas, "equipe")).toEqual([{ nome: "2 a 5 pessoas", valor: 2 }]);
  });
});
