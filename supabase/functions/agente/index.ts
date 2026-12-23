/**
 * O agente de IA: responde sobre os dados da empresa e propõe o que fazer.
 *
 * As consultas usam a sessão de quem perguntou, então ele vê o que a pessoa vê. A sessão do servidor
 * só guarda a conversa, a chave e a contagem. A resposta chega aos pedaços (uma linha de JSON por vez)
 * e é gravada mesmo que a pessoa saia da tela no meio.
 */
import { conversar, Recusa, type Evento } from "../_shared/agente/conversa.ts";
import { comoId, type Fonte } from "../_shared/agente/consultas.ts";
import { historico, HISTORICO, idsEm, situacao, TAMANHO_DA_PERGUNTA, tituloDaConversa, type QuemAltera, type Tela } from "../_shared/agente/texto.ts";
import { abrirIa } from "../_shared/assistente/uso.ts";
import { cors, entrar, json } from "../_shared/telefonia/resposta.ts";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const TABELA = { contato: ["contacts", "id, first_name, last_name"], empresa: ["companies", "id, name"], negocio: ["deals", "id, title"], orcamento: ["orcamentos", "id, titulo, numero"] } as const;
const curto = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
function lerTela(v: unknown): Tela | null {
  const t = v as { pagina?: unknown; recorte?: unknown; registro?: { tipo?: string; id?: unknown } } | null;
  const pagina = curto(t?.pagina, 80);
  if (!pagina) return null;
  const tipo = t?.registro?.tipo as keyof typeof TABELA, id = comoId(t?.registro?.id);
  return { pagina, recorte: curto(t?.recorte, 160) || null, registro: id && Object.hasOwn(TABELA, tipo) ? { tipo, id } : null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { sessao, db, quem } = await entrar(req);
    if (!quem.ok) return json({ error: quem.erro }, quem.status);
    const { orgId: org, userId } = quem;
    const corpo = await req.json().catch(() => ({}));
    const conversa = comoId(corpo.conversa), pergunta = curto(corpo.pergunta, TAMANHO_DA_PERGUNTA).trim();
    if (!conversa || !pergunta) return json({ error: "Escreva uma pergunta." }, 400);
    const tela = lerTela(corpo.tela);

    const { data: dona } = await db.from("agente_conversas").select("org_id, user_id").eq("id", conversa).maybeSingle().throwOnError();
    if (dona && (dona.org_id !== org || dona.user_id !== userId)) return json({ error: "Conversa não encontrada." }, 404);

    const [antes, plano, empresa, equipe, funis, aberto] = await Promise.all([
      db.from("agente_mensagens").select("quem, texto, acao, acao_estado").eq("conversa_id", conversa).order("created_at", { ascending: false }).limit(HISTORICO).throwOnError(),
      db.from("ia_da_empresa").select("agente_altera").eq("org_id", org).maybeSingle(),
      sessao.from("organizations").select("name, settings").eq("id", org).maybeSingle().throwOnError(),
      sessao.from("profiles").select("id, name, email").eq("org_id", org).order("name").limit(200).throwOnError(),
      sessao.from("pipelines").select("id, name, etapas:pipeline_stages(id, name, order, win_probability)").eq("org_id", org).order("created_at").throwOnError(),
      tela?.registro ? sessao.from(TABELA[tela.registro.tipo][0]).select(TABELA[tela.registro.tipo][1]).eq("org_id", org).eq("id", tela.registro.id).maybeSingle() : { data: null },
    ]);

    const ia = await abrirIa(db, org, "agente");
    if (!ia.ok) return json({ error: ia.erro }, ia.status);

    // deno-lint-ignore no-explicit-any
    type L = any;
    const nomes = new Map<string, string>(equipe.data.map((p: L) => [p.id, p.name || p.email]));
    const emOrdem = funis.data.map((f: L) => ({ id: f.id, nome: f.name, etapas: [...f.etapas].sort((a: L, b: L) => a.order - b.order) }));
    const etapas: Fonte["etapas"] = new Map(emOrdem.flatMap((f: L) => f.etapas.map((e: L) => [e.id, { nome: e.name, funil: f.id, ordem: e.order, chance: Number(e.win_probability) || 0 }] as const)));
    const altera = ((plano.data?.agente_altera ?? "todos") as QuemAltera) === "todos" || (plano.data?.agente_altera === "administradores" && quem.administra);
    const moeda = typeof empresa.data?.settings?.currency === "string" ? empresa.data.settings.currency : "BRL";
    const agora = new Date();
    const falas = antes.data.reverse();
    // Registro que a pessoa não vê não entra como contexto.
    const r = aberto.data as L;
    const visto = tela && { ...tela, registro: r ? tela.registro : null, nome: r ? r.title ?? r.titulo ?? r.name ?? ([r.first_name, r.last_name].filter(Boolean).join(" ") || `nº ${r.numero}`) : null };

    if (!dona) await db.from("agente_conversas").insert({ id: conversa, org_id: org, user_id: userId, titulo: tituloDaConversa(pergunta) }).throwOnError();
    const { data: minha } = await db.from("agente_mensagens").insert({ conversa_id: conversa, quem: "pessoa", texto: pergunta }).select("id, created_at").single().throwOnError();

    let mandar = (_: object) => {}, encerrar = () => {};
    const corrente = new ReadableStream<Uint8Array>({
      start(c) {
        const letras = new TextEncoder();
        mandar = (o) => { try { c.enqueue(letras.encode(`${JSON.stringify(o)}\n`)); } catch { /* A pessoa saiu; a resposta é gravada do mesmo jeito. */ } };
        encerrar = () => { try { c.close(); } catch { /* idem */ } };
      },
    });
    const trabalho = (async () => {
      try {
        const vistos = new Set(falas.flatMap((m: L) => idsEm(m.texto)) as string[]);
        if (visto?.registro) vistos.add(visto.registro.id.toLowerCase());
        const feito = await conversar(ia.chave, {
          fonte: { sessao, org, agora, nomes, etapas, quem: userId, moeda }, altera, vistos, historico: historico(falas), pergunta,
          situacao: situacao({ agora, empresa: empresa.data?.name ?? "", moeda, altera, tela: visto, equipe: [...nomes].map(([id, nome]) => ({ id, nome })), funis: emOrdem.map((f: L) => ({ ...f, etapas: f.etapas.map((e: L) => ({ id: e.id, nome: e.name })) })), pessoa: { id: userId, nome: nomes.get(userId) ?? "", administra: quem.administra } }),
          avisar: (e: Evento) => mandar(e),
        });
        const { data: mensagem } = await db.from("agente_mensagens").insert({ conversa_id: conversa, quem: "agente", texto: feito.texto, acao: feito.acao, acao_estado: feito.acao ? "aguardando" : null })
          .select("id, quem, texto, acao, acao_estado, created_at").single().throwOnError();
        await db.from("agente_conversas").update({ atualizada_em: new Date().toISOString() }).eq("id", conversa);
        mandar({ tipo: "fim", mensagem });
      } catch (e) {
        const erro = await ia.falhou(e);
        // A pergunta sem resposta sai, para tentar de novo sem repetir.
        await db.from("agente_mensagens").delete().eq("id", minha.id);
        if (!dona) await db.from("agente_conversas").delete().eq("id", conversa);
        mandar({ tipo: "erro", erro: e instanceof Recusa ? "Não consigo ajudar com isso. Tente perguntar de outro jeito." : erro });
      } finally {
        encerrar();
      }
    })();
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabalho);
    return new Response(corrente, { headers: { ...cors, "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" } });
  } catch (e) {
    console.error("agente", e instanceof Error ? e.message : e);
    return json({ error: "O agente não conseguiu responder. Tente de novo." }, 500);
  }
});
