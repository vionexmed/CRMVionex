/** O bastante do cliente do Supabase para exercitar o orçamento por link sem banco. Também é o que o servidor de teste usa. */
export type Linhas = Record<string, Record<string, unknown>[]>;

let proximo = 0;
const novoId = () => `f0000000-0000-4000-8000-${String(++proximo).padStart(12, "0")}`;

export function bancoDeMentira(t: Linhas) {
  const consulta = (tabela: string) => {
    const filtros: ((l: Record<string, unknown>) => boolean)[] = [];
    let limite = Infinity, ordem = "", contar = false, cabeca = false, campos: string[] | null = null;
    const ler = () => {
      let r = (t[tabela] ?? []).filter((l) => filtros.every((f) => f(l)));
      if (ordem) r = [...r].sort((a, b) => (String(a[ordem]) < String(b[ordem]) ? -1 : 1));
      const n = r.length;
      const linhas = r.slice(0, limite).map((l) => (campos ? Object.fromEntries(campos.map((c) => [c, l[c] ?? null])) : l));
      return { data: cabeca ? null : linhas, error: null as null, ...(contar ? { count: n } : {}) };
    };
    const q = {
      select: (c: string, o?: { count?: string; head?: boolean }) => { campos = c === "*" || c.includes("(") ? null : c.split(",").map((x) => x.trim()); contar = !!o?.count; cabeca = !!o?.head; return q; },
      eq: (c: string, v: unknown) => { filtros.push((l) => l[c] === v); return q; },
      in: (c: string, v: unknown[]) => { filtros.push((l) => v.includes(l[c])); return q; },
      gte: (c: string, v: string) => { filtros.push((l) => String(l[c]) >= v); return q; },
      order: (c: string) => { ordem = c; return q; },
      limit: (n: number) => { limite = n; return q; },
      update: (l: Record<string, unknown>) => ({
        eq: (c: string, v: unknown) => { filtros.push((x) => x[c] === v); return Object.assign(q, { then: (ok: (r: { error: null }) => unknown) => {
          for (const x of (t[tabela] ?? []).filter((y) => filtros.every((f) => f(y)))) Object.assign(x, l);
          return Promise.resolve({ error: null as null }).then(ok);
        } }); },
      }),
      insert: (l: Record<string, unknown>) => {
        const nova = { id: novoId(), created_at: new Date().toISOString(), ...l };
        (t[tabela] ??= []).push(nova);
        if (tabela === "orcamento_eventos" && ["mensagem", "renovar"].includes(String(nova["tipo" as keyof typeof nova]))) {
          const o = (t.orcamentos ?? []).find((x) => x.id === l.orcamento_id);
          if (o) o.pergunta_em = l.autor === "cliente" ? o.pergunta_em ?? nova.created_at : null;
        }
        return Promise.resolve({ data: null as null, error: null as null });
      },
      maybeSingle: async () => ({ data: ler().data?.[0] ?? null, error: null as null }),
      single: async () => ({ data: ler().data?.[0] ?? null, error: null as null }),
      then: (ok: (r: ReturnType<typeof ler>) => unknown, falha?: (e: unknown) => unknown) => Promise.resolve(ler()).then(ok, falha),
    };
    return q;
  };
  return {
    from: consulta,
    /** Aqui a sessão é o próprio id da pessoa. */
    auth: { getUser: async (sessao: string) => ({ data: { user: (t.profiles ?? []).some((p) => p.id === sessao) ? { id: sessao } : null } }) },
    /** O que as funções das migrações fazem. */
    rpc: async (nome: string, p: Record<string, unknown>) => {
      // `empresa_acesso` guarda o que o dono da plataforma bloqueou, como no banco.
      const acesso = (org: unknown) => (t.empresa_acesso ?? []).find((x) => x.org_id === org);
      if (nome === "trava_da_empresa") {
        const a = acesso(p._org);
        return { data: a?.bloqueada ? "empresa" : (a?.desligados as string[] | undefined)?.includes(String(p._recurso)) ? "recurso" : null, error: null as null };
      }
      if (nome === "get_user_org_id") {
        const org = (t.profiles ?? []).find((x) => x.id === p._user_id)?.org_id;
        return { data: acesso(org)?.bloqueada ? null : org ?? null, error: null as null };
      }
      const o = (t.orcamentos ?? []).find((x) => x.id === p._id);
      if (nome === "registrar_visualizacao_orcamento") {
        if (o) { o.visualizacoes = Number(o.visualizacoes ?? 0) + 1; o.visto_em ??= new Date().toISOString(); o.ultima_visualizacao_em = new Date().toISOString(); }
        return { data: o?.visualizacoes ?? null, error: null as null };
      }
      if (!o || o.decidido_em) return { data: "respondido", error: null as null };
      if (o.revisao !== p._revisao) return { data: "mudou", error: null as null };
      if (p._decisao === "aprovado") for (const i of t.orcamento_itens ?? []) if (i.orcamento_id === o.id && i.tipo !== "incluido") i.escolhido = (p._escolhidos as string[]).includes(String(i.id));
      Object.assign(o, { status: p._decisao, decidido_em: new Date().toISOString(), decidido_por: p._nome, motivo_recusa: p._motivo, resposta: p._resposta });
      (t.orcamento_eventos ??= []).push({ id: novoId(), created_at: new Date().toISOString(), org_id: o.org_id, orcamento_id: o.id, tipo: p._decisao, autor: "cliente", nome: p._nome, texto: p._motivo });
      return { data: "ok", error: null as null };
    },
  };
}
