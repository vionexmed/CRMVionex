import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useOrg } from "@/hooks/useOrg";
import { iaLigada, pedirAjuda, type Ajuda, type Jeito } from "@/lib/api/assistente";
import { mensagemErro } from "@/lib/erro-supabase";
import type { Conversa } from "./conversas";

const LIDAS = 30;

type Estado = {
  /** Cada pedido tem o seu: resposta de um pedido fechado ou trocado é ignorada. */
  pedido: number;
  pedindo: Jeito | null;
  ajuda: Ajuda | null;
  erro: string | null;
  /** O que a pessoa tinha escrito antes da IA, para "Desfazer". */
  antes: string;
  /** O texto que a IA pôs no campo. Nulo: a pessoa escreveu enquanto esperava, e o texto dela fica. */
  colocada: string | null;
  /** A última mensagem que a IA leu. Chegou outra: o que ela disse já não vale. */
  ate: string;
};

export type AjudaDaConversa = Pick<Estado, "pedindo" | "ajuda" | "erro" | "colocada"> & {
  pedir: (jeito: Jeito) => void;
  usar: () => void;
  desfazer: () => void;
  fechar: () => void;
};

/** A ajuda da IA, UMA POR CONVERSA: a resposta chega segundos depois, e outra pode estar aberta. */
export function useAjudaDaIa(rascunhos: Record<string, string>, escrever: (key: string, texto: string) => void) {
  const { orgId } = useOrg();
  const { data: ligada = false } = useQuery({ queryKey: ["ia-ligada", orgId], enabled: !!orgId, staleTime: 5 * 60_000, queryFn: () => iaLigada(orgId!) });
  const [estados, setEstados] = useState<Record<string, Estado>>({});
  const numero = useRef(0);
  const atuais = useRef({ rascunhos, estados });
  useEffect(() => { atuais.current = { rascunhos, estados }; });

  const fechar = (key: string) => setEstados(({ [key]: _fora, ...resto }) => resto);

  async function pedir(c: Conversa, jeito: Jeito) {
    const { key } = c;
    const rascunho = atuais.current.rascunhos[key] ?? "";
    const anterior = atuais.current.estados[key];
    const pedido = ++numero.current;
    // "Mais curta" sobre "Outra versão": desfazer volta ao que a PESSOA escreveu.
    const antes = anterior?.colocada && anterior.colocada === rascunho ? anterior.antes : rascunho;
    setEstados((e) => ({ ...e, [key]: { pedido, pedindo: jeito, ajuda: anterior?.ajuda ?? null, erro: null, antes, colocada: null, ate: c.ultima.id } }));
    const terminar = (campos: Partial<Estado>) => setEstados((e) => (e[key]?.pedido === pedido ? { ...e, [key]: { ...e[key], pedindo: null, ...campos } } : e));
    try {
      const ajuda = await pedirAjuda({ canal: c.canal, contato: c.contact_id, mensagens: c.mensagens.slice(-LIDAS).map((m) => m.id), jeito, rascunho });
      if (atuais.current.estados[key]?.pedido !== pedido) return;
      const livre = (atuais.current.rascunhos[key] ?? "") === rascunho;
      if (livre) escrever(key, ajuda.resposta);
      terminar({ ajuda, colocada: livre ? ajuda.resposta : null });
    } catch (e) {
      terminar({ erro: mensagemErro(e), ajuda: null });
    }
  }

  /** Nulo: a IA não está no plano da empresa. */
  const da = (c: Conversa): AjudaDaConversa | null => {
    if (!ligada) return null;
    const e = estados[c.key];
    const vale = !!e && (e.ate === c.ultima.id || !!e.pedindo);
    return {
      pedindo: e?.pedindo ?? null, ajuda: vale ? e.ajuda : null, erro: vale ? e.erro : null, colocada: e?.colocada ?? null,
      pedir: (jeito) => void pedir(c, jeito),
      usar: () => {
        if (!e?.ajuda) return;
        const { resposta } = e.ajuda;
        setEstados((x) => ({ ...x, [c.key]: { ...e, antes: atuais.current.rascunhos[c.key] ?? "", colocada: resposta } }));
        escrever(c.key, resposta);
      },
      desfazer: () => { if (e) escrever(c.key, e.antes); fechar(c.key); },
      fechar: () => fechar(c.key),
    };
  };
  return { da, fechar };
}
