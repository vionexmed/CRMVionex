import type { ConversaDoAgente } from "@/lib/api/agente";

/** As conversas, já da mais nova para a mais antiga, em hoje, ontem, esta semana e antes. */
export function porDia(conversas: ConversaDoAgente[], agora: Date) {
  const inicio = (atras: number) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - atras).getTime();
  const faixas = [{ rotulo: "Hoje", de: inicio(0) }, { rotulo: "Ontem", de: inicio(1) }, { rotulo: "Últimos 7 dias", de: inicio(7) }, { rotulo: "Antes", de: -Infinity }]
    .map((f) => ({ ...f, conversas: [] as ConversaDoAgente[] }));
  for (const c of conversas) faixas.find((f) => Date.parse(c.atualizada_em) >= f.de)?.conversas.push(c);
  return faixas.filter((f) => f.conversas.length > 0);
}
