import { createContext, useContext, useEffect } from "react";
import type { Registro } from "@/lib/api/agente";

/** O que quase não muda: quem abre o painel não se redesenha a cada palavra que o agente escreve. */
export type Agente = {
  /** A empresa tem a IA no plano. */
  ligado: boolean;
  aberto: boolean;
  /** Abre o painel ao lado da tela; no celular, vai para a página. */
  abrir: () => void;
  fechar: () => void;
  /** O que a tela mostra agora ("este mês, toda a equipe"), para "como estamos?" fazer sentido. */
  mostrar: (recorte: string | null) => void;
};
export type Andamento = { conversa: string; pergunta: string; passo: string | null; texto: string };
export type ConversaAberta = {
  id: string;
  /** Ainda não existe no banco: nasce com a primeira pergunta. */
  nova: boolean;
  /** Nulo começa uma conversa nova. */
  trocar: (id: string | null) => void;
  andamento: Andamento | null;
  falha: { conversa: string; motivo: string } | null;
  perguntar: (texto: string) => void;
  /** O que a tela mostra agora, dito pela página. */
  recorte: string | null;
  /** O que está escrito no campo. Vale para a página e para o painel. */
  texto: string;
  escrever: (texto: string) => void;
};

const nada = () => {};
export const ContextoDoAgente = createContext<Agente>({ ligado: false, aberto: false, abrir: nada, fechar: nada, mostrar: nada });
export const ContextoDaConversa = createContext<ConversaAberta | null>(null);
export const useAgente = () => useContext(ContextoDoAgente);
export function useConversaDoAgente(): ConversaAberta {
  const c = useContext(ContextoDaConversa);
  if (!c) throw new Error("useConversaDoAgente fora do ProvedorDoAgente");
  return c;
}

/** A página conta ao agente o que a pessoa está vendo. Ao sair dela, deixa de valer. */
export function useRecorteDoAgente(recorte: string | null) {
  const { mostrar } = useAgente();
  useEffect(() => { mostrar(recorte); return () => mostrar(null); }, [mostrar, recorte]);
}

export const caminhoDoRegistro = (tipo: Registro, id: string) => ({
  negocio: `/deals/${id}`, contato: `/contacts?id=${id}`, empresa: `/companies?id=${id}`, orcamento: `/orcamentos?id=${id}`,
  conversa: `/atendimento?thread=${encodeURIComponent(`whatsapp:${id}`)}`,
})[tipo];

const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
/** O registro aberto na tela, lido do endereço. */
export function registroDaTela(pathname: string, busca: string): { tipo: "contato" | "empresa" | "negocio" | "orcamento"; id: string } | null {
  const p = new URLSearchParams(busca), rota = pathname.replace(/\/+$/, "");
  const achado = rota.startsWith("/deals/") ? ["negocio", rota.slice(7)] as const
    : rota === "/contacts" ? ["contato", p.get("id")] as const
    : rota === "/companies" ? ["empresa", p.get("id")] as const
    : rota === "/orcamentos" ? ["orcamento", p.get("id")] as const
    : rota === "/atendimento" ? ["contato", p.get("thread")?.split(":").pop()] as const
    : null;
  return achado?.[1] && ID.test(achado[1]) ? { tipo: achado[0], id: achado[1] } : null;
}

/** O que perguntar, conforme o que a pessoa tem na frente. */
export function sugestoes(pathname: string, busca: string, recorte: string | null): string[] {
  const registro = registroDaTela(pathname, busca);
  if (registro) return {
    contato: ["Resuma este contato", "O que eu faço a seguir?", "Escreva uma mensagem de retorno"],
    empresa: ["Resuma esta empresa", "O que está em aberto com ela?", "Quando falamos pela última vez?"],
    negocio: ["Resuma este negócio", "O que falta para fechar?", "Crie uma tarefa de retorno para amanhã"],
    orcamento: ["Resuma este orçamento", "O cliente já viu?", "Escreva uma mensagem cobrando resposta"],
  }[registro.tipo];
  if (recorte) return ["O que mudou neste período?", "O que está puxando o resultado?", "O que eu faço primeiro?"];
  return ["Como estão as vendas deste mês?", "Quem precisa de resposta hoje?", "Quais negócios estão parados?"];
}

export type Pedaco = { tipo: "texto" | "negrito"; texto: string } | { tipo: "link"; texto: string; para: string };
export type BlocoDoTexto =
  | { tipo: "paragrafo"; linhas: Pedaco[][] }
  | { tipo: "lista"; itens: Pedaco[][] }
  | { tipo: "numeros"; itens: { rotulo: string; valor: string }[] }
  | { tipo: "registros"; itens: { nome: Pedaco[]; detalhes: string[] }[] };

const PEDACO = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((contato|empresa|negocio|orcamento|conversa):([^)\s]+)\)/g;
export function lerPedacos(linha: string): Pedaco[] {
  const saida: Pedaco[] = [];
  let fim = 0;
  const texto = (t: string) => { if (t) saida.push({ tipo: "texto", texto: t }); };
  for (const m of linha.matchAll(PEDACO)) {
    texto(linha.slice(fim, m.index));
    if (m[1]) saida.push(...lerPedacos(m[1]).map((p) => (p.tipo === "texto" ? { ...p, tipo: "negrito" as const } : p)));
    else if (ID.test(m[4])) saida.push({ tipo: "link", texto: m[2], para: caminhoDoRegistro(m[3] as Registro, m[4]) });
    else texto(m[2]);
    fim = m.index + m[0].length;
  }
  texto(linha.slice(fim));
  return saida;
}

/**
 * O texto do agente em blocos. Só o que as instruções dele preveem vira desenho; o resto é texto puro, e
 * nada do que ele escreve vira HTML. `chegando`: ainda sendo escrito, com o último link pela metade.
 */
export function lerTexto(original: string, chegando = false): BlocoDoTexto[] {
  const blocos: BlocoDoTexto[] = [];
  // O "R$" não se separa do número no fim da linha.
  const bruto = original.replace(/R\$ (?=\d)/g, "R$\u00a0");
  const texto = chegando ? bruto.replace(/(?:\[[^\]\n]*(?:\](?:\([^)\n]*)?)?|\*{1,2}[^*\n]*|`{1,3}[a-z]*)$/, "") : bruto;
  texto.split(/^```/m).forEach((parte, i) => {
    const cerca = i % 2 === 1 ? /^(numeros|lista)[^\S\n]*\n?/.exec(parte) : null;
    const linhas = (cerca ? parte.slice(cerca[0].length) : i % 2 === 1 ? parte.replace(/^[^\n]*\n?/, "") : parte).split("\n");
    if (cerca) {
      const celulas = linhas.filter((l) => l.trim()).map((l) => l.split("|").map((c) => c.trim()));
      if (cerca[1] === "numeros") {
        const itens = celulas.filter((c) => c[0] && c[1]).map(([rotulo, valor]) => ({ rotulo, valor: valor.replace(/\*\*/g, "") }));
        if (itens.length) blocos.push({ tipo: "numeros", itens });
      } else if (celulas.length) {
        blocos.push({ tipo: "registros", itens: celulas.map(([nome, ...detalhes]) => ({ nome: lerPedacos(nome.replace(/^[-*]\s+/, "")), detalhes: detalhes.filter(Boolean).map((d) => d.replace(/\*\*/g, "")) })) });
      }
      return;
    }
    let ultimo: BlocoDoTexto | null = null;
    for (const linha of linhas) {
      const item = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(linha);
      if (!linha.trim()) { ultimo = null; continue; }
      if (item) {
        if (ultimo?.tipo !== "lista") { ultimo = { tipo: "lista", itens: [] }; blocos.push(ultimo); }
        ultimo.itens.push(lerPedacos(item[1]));
      } else {
        if (ultimo?.tipo !== "paragrafo") { ultimo = { tipo: "paragrafo", linhas: [] }; blocos.push(ultimo); }
        ultimo.linhas.push(lerPedacos(linha.replace(/^#+\s+/, "").trim()));
      }
    }
  });
  return blocos;
}
