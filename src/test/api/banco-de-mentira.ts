/**
 * Um supabase de mentira que ANOTA as chamadas e devolve o que o teste mandar, na ordem.
 * Serve para o que importa nas gravações: a ordem delas, as condições e o que se faz com a resposta.
 */
type Resposta = { data?: unknown; error?: unknown; count?: number };
export type Chamada = { tabela: string; passos: [string, ...unknown[]][] };

export function bancoDeMentira() {
  const chamadas: Chamada[] = [];
  let respostas: Resposta[] = [];
  const from = (tabela: string) => {
    const chamada: Chamada = { tabela, passos: [] };
    const alvo: Record<string, unknown> = {};
    const consulta: unknown = new Proxy(alvo, {
      get: (_, nome: string) => {
        if (nome === "then") {
          chamadas.push(chamada);
          const r: Required<Omit<Resposta, "count">> & Resposta = { data: null, error: null, ...respostas.shift() };
          return (ok: (v: unknown) => unknown, erro: (e: unknown) => unknown) => Promise.resolve(r).then(ok, erro);
        }
        return (...args: unknown[]) => { chamada.passos.push([nome, ...args]); return consulta; };
      },
    });
    return consulta;
  };
  return {
    from,
    /** O que cada consulta vai responder, na ordem em que forem esperadas. */
    responder: (...r: Resposta[]) => { chamadas.length = 0; respostas = r; },
    /** "orcamento_itens.insert", na ordem. */
    ordem: () => chamadas.map((c) => `${c.tabela}.${c.passos.find(([n]) => ["insert", "update", "delete"].includes(n))?.[0] ?? "select"}`),
    passo: (i: number, nome: string) => chamadas[i].passos.filter(([n]) => n === nome).map(([, ...a]) => a),
  };
}
