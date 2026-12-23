/**
 * O que o agente pode PROPOR. Nada aqui grava: cada ferramenta confere os ids com a sessão da pessoa e
 * devolve o cartão que ela vai confirmar. Preço sai do catálogo, nunca do que a IA escreveu.
 */
import { comoDia, comoId, comoTexto, type Fonte } from "./consultas.ts";
import { diaDe, type Acao } from "./texto.ts";

// deno-lint-ignore no-explicit-any
type Qualquer = any;
type Entrada = Record<string, unknown>;
export type Proposta = { name: string; description: string; input_schema: object; altera: boolean; fazer: (f: Fonte & { quem: string; moeda: string }, e: Entrada) => Promise<Acao> };

const texto = (description: string) => ({ type: "string", description });
const objeto = (properties: object, required: string[] = []) => ({ type: "object", additionalProperties: false, properties, required });
const lista = (v: unknown): Entrada[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const nome = (c: Qualquer) => [c?.first_name, c?.last_name].filter(Boolean).join(" ");
const dinheiro = (v: number, moeda: string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: moeda }).format(v);
const diaCurto = (dia: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(`${dia}T12:00:00Z`));
const MAXIMO = 10;

/** Os registros citados, conferidos na empresa da pessoa. Um que falte derruba a proposta inteira. */
async function buscar(f: Fonte, tabela: string, colunas: string, ids: (string | null)[]): Promise<Map<string, Qualquer>> {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map();
  const { data } = await f.sessao.from(tabela).select(colunas).eq("org_id", f.org).in("id", unicos).throwOnError();
  if (data.length < unicos.length) throw new Error("Um dos registros não existe ou esta pessoa não o vê. Procure de novo e use o id devolvido.");
  return new Map(data.map((r: Qualquer) => [r.id, r]));
}
/** Id que veio escrito mas não é um id é erro da IA, e não "sem registro". */
const idOpcional = (v: unknown, campo: string) => {
  if (v === undefined || v === null || v === "") return null;
  const id = comoId(v);
  if (!id) throw new Error(`${campo} não é um id válido.`);
  return id;
};

const TIPOS = { task: "Tarefa", call: "Ligação", meeting: "Reunião", email: "E-mail" } as const;

export const PROPOSTAS: Proposta[] = [
  {
    name: "propor_tarefas", altera: true,
    description: "Mostra um cartão para a pessoa criar uma ou mais tarefas (até 10). Ligue cada uma ao negócio ou ao contato quando houver.",
    input_schema: objeto({
      tarefas: { type: "array", items: objeto({
        titulo: texto("Curto, começando por verbo"), tipo: { type: "string", enum: ["task", "call", "meeting", "email"], description: "tarefa, ligação, reunião ou e-mail" },
        dia: texto("AAAA-MM-DD"), hora: texto("HH:MM. Padrão 09:00"), responsavel_id: texto("Padrão: quem está falando"), contato_id: texto("Opcional"), negocio_id: texto("Opcional"), empresa_id: texto("Opcional"), observacao: texto("Opcional"),
      }, ["titulo", "tipo", "dia"]) },
    }, ["tarefas"]),
    fazer: async (f, e) => {
      const pedidas = lista(e.tarefas);
      if (!pedidas.length || pedidas.length > MAXIMO) throw new Error(`Proponha de 1 a ${MAXIMO} tarefas.`);
      const ids = pedidas.map((t) => ({ contato: idOpcional(t.contato_id, "contato_id"), negocio: idOpcional(t.negocio_id, "negocio_id"), empresa: idOpcional(t.empresa_id, "empresa_id") }));
      const [negocios, contatos, empresas] = await Promise.all([
        buscar(f, "deals", "id, title, contact_id, company_id", ids.map((i) => i.negocio)),
        buscar(f, "contacts", "id, first_name, last_name, company_id", ids.map((i) => i.contato)),
        buscar(f, "companies", "id, name", ids.map((i) => i.empresa)),
      ]);
      const hoje = diaDe(f.agora);
      const dados = pedidas.map((t, i) => {
        const titulo = comoTexto(t.titulo, 160), dia = comoDia(t.dia);
        if (!titulo || !dia) throw new Error("Cada tarefa precisa de título e de um dia válido.");
        if (dia < hoje) throw new Error("O dia da tarefa já passou.");
        const responsavel = idOpcional(t.responsavel_id, "responsavel_id") ?? f.quem;
        if (!f.nomes.has(responsavel)) throw new Error("O responsável não é da equipe.");
        const hora = typeof t.hora === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.hora) ? t.hora : "09:00";
        const n = negocios.get(ids[i].negocio ?? "");
        const contato = n?.contact_id ?? ids[i].contato;
        return {
          titulo, tipo: (t.tipo as string) in TIPOS ? t.tipo as keyof typeof TIPOS : "task" as const, prazo: `${dia}T${hora}:00-03:00`, responsavel, contato, negocio: ids[i].negocio,
          empresa: n?.company_id ?? contatos.get(contato ?? "")?.company_id ?? ids[i].empresa, observacao: comoTexto(t.observacao, 1000) || null,
        };
      });
      return {
        tipo: "tarefas", titulo: dados.length === 1 ? "Criar uma tarefa" : `Criar ${dados.length} tarefas`, dados,
        linhas: dados.map((d, i) => [d.titulo, negocios.get(d.negocio ?? "")?.title ?? (nome(contatos.get(ids[i].contato ?? "")) || empresas.get(ids[i].empresa ?? "")?.name), `${diaCurto(d.prazo.slice(0, 10))}, ${d.prazo.slice(11, 16)}`, d.responsavel === f.quem ? null : f.nomes.get(d.responsavel)].filter(Boolean).join(" · ")),
      };
    },
  },
  {
    name: "propor_mudanca_de_etapa", altera: true,
    description: "Mostra um cartão para a pessoa mudar um ou mais negócios abertos (até 10) de etapa. Não serve para marcar ganho ou perdido.",
    input_schema: objeto({ negocios: { type: "array", items: objeto({ negocio_id: texto("O negócio"), etapa_id: texto("A etapa nova") }, ["negocio_id", "etapa_id"]) } }, ["negocios"]),
    fazer: async (f, e) => {
      const pedidos = lista(e.negocios).map((n) => ({ negocio: comoId(n.negocio_id), etapa: comoId(n.etapa_id) }));
      if (!pedidos.length || pedidos.length > MAXIMO || pedidos.some((p) => !p.negocio || !p.etapa)) throw new Error(`Informe de 1 a ${MAXIMO} negócios, com o id da etapa nova.`);
      if (new Set(pedidos.map((p) => p.negocio)).size < pedidos.length) throw new Error("O mesmo negócio aparece duas vezes.");
      const negocios = await buscar(f, "deals", "id, title, status, stage_id", pedidos.map((p) => p.negocio));
      const linhas = pedidos.map((p) => {
        const n = negocios.get(p.negocio!), nova = f.etapas.get(p.etapa!), atual = f.etapas.get(n.stage_id ?? "");
        if (!nova) throw new Error("Etapa não encontrada.");
        if (n.status !== "open") throw new Error(`"${n.title}" já está encerrado.`);
        if (n.stage_id === p.etapa) throw new Error(`"${n.title}" já está nessa etapa.`);
        return `${n.title}: ${atual?.nome ?? "sem etapa"} → ${nova.nome}`;
      });
      return { tipo: "etapas", titulo: linhas.length === 1 ? "Mudar o negócio de etapa" : `Mudar ${linhas.length} negócios de etapa`, linhas, dados: pedidos as { negocio: string; etapa: string }[] };
    },
  },
  {
    name: "propor_mensagem", altera: false,
    description: "Prepara uma mensagem de WhatsApp ou Instagram para um contato. O botão leva a pessoa à conversa com o texto no campo; é ela quem envia. Leia a conversa com `ver_ficha` antes de escrever.",
    input_schema: objeto({ contato_id: texto("O contato"), canal: { type: "string", enum: ["whatsapp", "instagram"] }, texto: texto("A mensagem pronta, no tom que a equipe já usa. Sem prometer preço, prazo ou desconto que não esteja nos dados") }, ["contato_id", "canal", "texto"]),
    fazer: async (f, e) => {
      const contato = comoId(e.contato_id), canal = e.canal === "instagram" ? "instagram" as const : "whatsapp" as const;
      const mensagem = comoTexto(e.texto, canal === "whatsapp" ? 4000 : 1000);
      if (!contato || !mensagem) throw new Error("Informe o contato e o texto.");
      const c = (await buscar(f, "contacts", "id, first_name, last_name, phone", [contato])).get(contato);
      const { count } = await f.sessao.from("mensagens_do_atendimento").select("id", { count: "exact", head: true }).eq("org_id", f.org).eq("contact_id", contato).eq("canal", canal);
      if (!count && (canal === "instagram" || !c.phone)) throw new Error(canal === "instagram" ? "Este contato nunca escreveu no Instagram, então não há conversa para responder." : "Este contato não tem telefone nem conversa no WhatsApp.");
      return { tipo: "mensagem", titulo: `Mensagem para ${nome(c)}`, linhas: [mensagem], dados: { contato, canal, texto: mensagem } };
    },
  },
  {
    name: "propor_orcamento", altera: true,
    description: "Mostra um cartão para a pessoa criar um orçamento em rascunho, com itens do catálogo. O preço vem do catálogo.",
    input_schema: objeto({
      titulo: texto("Opcional"), contato_id: texto("O cliente"), negocio_id: texto("Opcional"), validade: texto("Opcional, AAAA-MM-DD"),
      itens: { type: "array", items: objeto({ produto_id: texto("Do catálogo"), quantidade: { type: "number" }, desconto: { type: "number", description: "Em dinheiro, no total da linha. Só se a pessoa pediu" } }, ["produto_id", "quantidade"]) },
    }, ["itens"]),
    fazer: async (f, e) => {
      const itens = lista(e.itens);
      if (!itens.length || itens.length > 30) throw new Error("Informe de 1 a 30 itens do catálogo.");
      const negocio = idOpcional(e.negocio_id, "negocio_id");
      const ids = itens.map((i) => comoId(i.produto_id));
      if (ids.some((i) => !i)) throw new Error("Cada item precisa do id de um produto do catálogo.");
      const [negocios, produtos] = await Promise.all([buscar(f, "deals", "id, contact_id, company_id", [negocio]), buscar(f, "produtos", "id, nome, descricao, unidade, preco, moeda", ids)]);
      const n = negocios.get(negocio ?? "");
      const contato = n?.contact_id ?? idOpcional(e.contato_id, "contato_id");
      const c = (await buscar(f, "contacts", "id, first_name, last_name, company_id", [contato])).get(contato ?? "");
      const moedas = new Set([...produtos.values()].map((p) => p.moeda ?? f.moeda));
      if (moedas.size > 1) throw new Error("Os produtos têm moedas diferentes: faça um orçamento para cada moeda.");
      const moeda = [...moedas][0] as string;
      const linhas = itens.map((i, k) => {
        const p = produtos.get(ids[k]!), quantidade = Number(i.quantidade), desconto = Number(i.desconto ?? 0);
        if (!(quantidade > 0) || quantidade > 1e6) throw new Error("Quantidade inválida.");
        if (!(desconto >= 0) || desconto > quantidade * Number(p.preco)) throw new Error("Desconto inválido.");
        return { produto_id: p.id, nome: p.nome, descricao: p.descricao, unidade: p.unidade ?? "un", preco_unit: Number(p.preco), quantidade, desconto };
      });
      const validade = comoDia(e.validade);
      if (validade && validade < diaDe(f.agora)) throw new Error("A validade já passou.");
      const total = linhas.reduce((s, i) => s + i.preco_unit * i.quantidade - i.desconto, 0);
      return {
        tipo: "orcamento", titulo: `Criar orçamento${c ? ` para ${nome(c)}` : ""}: ${dinheiro(total, moeda)}`,
        linhas: [...linhas.map((i) => `${i.quantidade.toLocaleString("pt-BR")} × ${i.nome} · ${dinheiro(i.preco_unit * i.quantidade - i.desconto, moeda)}`), ...(validade ? [`Válido até ${diaCurto(validade)}`] : [])],
        dados: { titulo: comoTexto(e.titulo, 160) || null, contato, empresa: n?.company_id ?? c?.company_id ?? null, negocio, validade, moeda, itens: linhas },
      };
    },
  },
];
