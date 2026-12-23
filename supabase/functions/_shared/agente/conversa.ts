/** O laço do agente: pergunta à IA, roda o que ela pediu e devolve, até ela terminar. */
import Anthropic from "npm:@anthropic-ai/sdk@1.23.0";
import { CONSULTAS, type Fonte } from "./consultas.ts";
import { PROPOSTAS } from "./propostas.ts";
import { conferirLinks, idsEm, INSTRUCOES, type Acao } from "./texto.ts";

export type Evento = { tipo: "passo"; texto: string } | { tipo: "texto"; texto: string } | { tipo: "apaga" };
// deno-lint-ignore no-explicit-any
type Bloco = any;

const VOLTAS = 9;
const PRAZO = 100_000;
const TAMANHO_DO_RESULTADO = 40_000;

/**
 * O que volta para a IA na volta seguinte: a resposta inteira, sem mexer. Se o modelo trocou no meio,
 * o raciocínio e os pedidos de antes da troca são do outro e não valem mais.
 */
export function paraDevolver(content: Bloco[]): Bloco[] {
  const troca = content.findLastIndex((b) => b.type === "fallback");
  return troca < 0 ? content : content.filter((b, i) => i >= troca || !["thinking", "redacted_thinking", "tool_use"].includes(b.type));
}

/** Erro nosso explica o que corrigir; o do banco não diz nada que ajude a IA. */
const motivo = (e: unknown) => (e instanceof Error && !("code" in e) && !(e instanceof TypeError) ? e.message : "Não foi possível consultar isto agora.");

export async function conversar(chave: string, p: {
  fonte: Fonte & { quem: string; moeda: string }; altera: boolean; vistos: Set<string>;
  historico: { role: "user" | "assistant"; content: string }[]; situacao: string; pergunta: string; avisar: (e: Evento) => void;
}): Promise<{ texto: string; acao: Acao | null }> {
  const cliente = new Anthropic({ apiKey: chave, timeout: PRAZO, maxRetries: 2 });
  const propostas = PROPOSTAS.filter((f) => p.altera || !f.altera);
  const tools = [...CONSULTAS, ...propostas].map(({ name, description, input_schema }) => ({ name, description, input_schema, eager_input_streaming: true }));
  const messages: { role: "user" | "assistant"; content: Bloco }[] = [
    ...p.historico,
    { role: "user", content: [{ type: "text", text: `<situacao>\n${p.situacao}\n</situacao>` }, { type: "text", text: p.pergunta }] },
  ];
  const inicio = Date.now();
  let acao: Acao | null = null, dito = "";

  for (let volta = 1; volta <= VOLTAS; volta++) {
    const ultima = volta === VOLTAS || Date.now() - inicio > PRAZO * 0.7;
    const corrente = cliente.beta.messages.stream({
      model: "claude-opus-5-6", max_tokens: 16_000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium" }, tools, tool_choice: { type: ultima ? "none" : "auto" },
      cache_control: { type: "ephemeral" }, system: [{ type: "text", text: INSTRUCOES, cache_control: { type: "ephemeral" } }], messages,
      // deno-lint-ignore no-explicit-any
    } as any);
    corrente.on("text", (t: string) => p.avisar({ tipo: "texto", texto: t }));
    const r = await corrente.finalMessage();
    const texto = r.content.filter((b: Bloco) => b.type === "text").map((b: Bloco) => b.text).join("").trim();
    if (r.stop_reason === "refusal") throw new Recusa();
    if (r.stop_reason !== "tool_use") {
      dito = texto || dito;
      if (r.stop_reason === "max_tokens" && !dito) throw new Error("A resposta passou do tamanho.");
      break;
    }
    dito = texto || dito;
    if (texto) p.avisar({ tipo: "apaga" });
    const conteudo = paraDevolver(r.content);
    const pedidos = conteudo.filter((b) => b.type === "tool_use");
    const resultados = await Promise.all(pedidos.map(async (b) => {
      const responder = (content: string, is_error = false) => ({ type: "tool_result", tool_use_id: b.id, content, is_error });
      // Com os argumentos chegando aos pedaços, conferir a forma é nosso trabalho.
      if (!b.input || typeof b.input !== "object" || Array.isArray(b.input)) return responder("Os dados do pedido chegaram incompletos. Tente de novo.", true);
      try {
        const proposta = propostas.find((f) => f.name === b.name);
        if (proposta) {
          if (acao) return responder("Já há um cartão nesta resposta. Proponha o resto depois que a pessoa responder.", true);
          p.avisar({ tipo: "passo", texto: "Preparando a proposta" });
          const nova = await proposta.fazer(p.fonte, b.input);
          if (acao) return responder("Já há um cartão nesta resposta.", true);
          acao = nova;
          return responder(`Cartão mostrado à pessoa: ${nova.titulo}. Ainda não foi feito. Termine com uma frase curta, sem repetir o cartão.`);
        }
        const consulta = CONSULTAS.find((f) => f.name === b.name);
        if (!consulta) return responder("Esta ferramenta não existe.", true);
        p.avisar({ tipo: "passo", texto: consulta.passo });
        const saida = JSON.stringify(await consulta.fazer(p.fonte, b.input));
        for (const id of idsEm(saida)) p.vistos.add(id);
        return responder(saida.length > TAMANHO_DO_RESULTADO ? `${saida.slice(0, TAMANHO_DO_RESULTADO)}\n(cortado: peça menos registros)` : saida);
      } catch (e) {
        console.error("agente", b.name, e instanceof Error ? e.message : e);
        return responder(motivo(e), true);
      }
    }));
    messages.push({ role: "assistant", content: conteudo }, { role: "user", content: resultados });
  }
  const texto = conferirLinks(dito, p.vistos);
  if (!texto && !acao) throw new Error("A IA não escreveu resposta.");
  return { texto, acao };
}

export class Recusa extends Error {}
