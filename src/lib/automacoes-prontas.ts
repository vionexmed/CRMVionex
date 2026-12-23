import type { Json } from "@/integrations/supabase/types";

/** As mesmas chaves e os mesmos padrões das migrações 20261222180000 e 20261226100000, que é quem executa. */
export type ChaveDaAutomacao = "lead_novo" | "negocio_parado" | "negocio_ganho" | "orcamento_aprovado";

export type AjustesDaAutomacao = {
  lead_novo: { tag: string; tirar_tag: boolean; criar_tarefa: boolean; tarefa: string; prazo_horas: number };
  negocio_parado: { dias: number; tarefa: string; por_pessoa: number };
  negocio_ganho: { tarefas: { titulo: string; dias: number }[] };
  orcamento_aprovado: { usar_total: boolean };
};

export const AJUSTES_PADRAO: AjustesDaAutomacao = {
  lead_novo: { tag: "Lead novo", tirar_tag: true, criar_tarefa: true, tarefa: "Fazer o primeiro contato", prazo_horas: 24 },
  negocio_parado: { dias: 7, tarefa: "Retomar o contato", por_pessoa: 5 },
  negocio_ganho: {
    tarefas: [
      { titulo: "Agradecer e combinar os próximos passos", dias: 1 },
      { titulo: "Conferir se está tudo certo com o cliente", dias: 15 },
      { titulo: "Pedir indicação", dias: 30 },
    ],
  },
  orcamento_aprovado: { usar_total: true },
};

/** O que está gravado por cima do padrão. Valor de outro tipo é ignorado, como o banco faz. */
export function lerAjustes<C extends ChaveDaAutomacao>(chave: C, gravado: Json | undefined): AjustesDaAutomacao[C] {
  const padrao = AJUSTES_PADRAO[chave];
  const dele = gravado && typeof gravado === "object" && !Array.isArray(gravado) ? gravado : {};
  return Object.fromEntries(Object.entries(padrao).map(([k, v]) => {
    const g = dele[k];
    return [k, typeof g === typeof v && Array.isArray(g) === Array.isArray(v) ? g : v];
  })) as AjustesDaAutomacao[C];
}
