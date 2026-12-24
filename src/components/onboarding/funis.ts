import type { FunilSugerido } from "@/lib/perfil-da-empresa";

/** Um ponto de partida por jeito de vender, e não por ramo: tudo se edita depois. */
export const FUNIS: readonly { id: FunilSugerido; rotulo: string; nome: string; etapas: readonly (readonly [nome: string, chance: number])[] }[] = [
  { id: "simples", rotulo: "Venda simples", nome: "Vendas", etapas: [["Novo", 10], ["Contato feito", 30], ["Proposta", 60], ["Fechamento", 90]] },
  { id: "consultiva", rotulo: "Venda consultiva", nome: "Vendas", etapas: [["Lead", 10], ["Qualificação", 25], ["Apresentação", 40], ["Proposta", 55], ["Negociação", 75], ["Fechamento", 90]] },
  { id: "projetos", rotulo: "Serviços e projetos", nome: "Projetos", etapas: [["Pedido", 10], ["Diagnóstico", 30], ["Orçamento", 55], ["Aprovação", 80]] },
  { id: "assinaturas", rotulo: "Assinaturas e software", nome: "Assinaturas", etapas: [["Lead", 10], ["Demonstração", 30], ["Teste", 50], ["Proposta", 70], ["Contrato", 90]] },
  { id: "visitas", rotulo: "Imóveis e veículos", nome: "Vendas", etapas: [["Interesse", 10], ["Visita", 35], ["Proposta", 60], ["Documentação", 85]] },
  { id: "agenda", rotulo: "Agendamento e consulta", nome: "Atendimentos", etapas: [["Contato", 10], ["Agendado", 40], ["Compareceu", 65], ["Orçamento", 80]] },
];
export const funilDe = (id: FunilSugerido) => FUNIS.find((f) => f.id === id) ?? FUNIS[0];
