import { Copy, Plus, Trash2, X } from "@/components/icones";
import { BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useMembers } from "@/hooks/queries/useMembers";
import { canalDo, duracao, letrasDoBotao, LIMITES, pediuDeProposito, saidasDe, type Bloco, type Canal, type Condicao, type Config, type Fluxo } from "@/lib/atendente";
import { CampoDeTexto } from "./CampoDeTexto";
import { CATALOGO, rotuloDoBloco } from "./catalogo";
import { Escolher } from "./campos";
import { EditorDoGatilho } from "./EditorDoGatilho";
import { PartesDoBloco } from "./PartesDoBloco";
import { duplicar, ligar, mudarBloco, novoId, remover } from "./operacoes";

const ESPERAS = [0, 15, 30, 60, 180, 360, 720, 1380];
const CONDICOES: (readonly [Condicao, string])[] = [["aberto", "Aberto ou fechado"], ["segue", "Segue o perfil ou não"], ["lead", "Lead novo ou já cliente"], ["primeira", "Primeira conversa ou não"]];
const RECOMECOS = [[1, "1 hora"], [12, "12 horas"], [24, "1 dia"], [72, "3 dias"], [168, "7 dias"], [720, "30 dias"]] as const;

export function EditorDoBloco({ config, id, etapas, mudar, mudarConfig, fechar, escolher, abrirAjustes }: {
  config: Config; id: string;
  /** As etapas dos funis, com o nome que a pessoa lê. */
  etapas: readonly (readonly [string, string])[];
  mudar: (fn: (f: Fluxo) => Fluxo, chave?: string) => void; mudarConfig: (m: Partial<Config>) => void;
  fechar: () => void; escolher: (id: string) => void; abrirAjustes: (parte: "ia" | "equipe") => void;
}) {
  const { data: membros = [] } = useMembers();
  const { blocos, ligacoes, gatilho } = config.fluxo, canal = canalDo(config.fluxo);
  const b = blocos.find((x) => x.id === id);
  if (!b) return null;
  const { nome, descricao, icone: Icone } = CATALOGO[b.tipo];
  const por = (m: Partial<Bloco>, campo = "") => mudar((f) => mudarBloco(f, id, m), campo && `${id}:${campo}`);
  /** A partir da lista ATUAL: o arquivo termina de subir depois, e não pode apagar o que se escreveu enquanto isso. */
  const partes = (fn: (p: Bloco["partes"]) => Bloco["partes"], campo?: string) => mudar((f) => { const x = f.blocos.find((k) => k.id === id); return x ? mudarBloco(f, id, { partes: fn(x.partes) }) : f; }, campo && `${id}:${campo}`);
  const guardados = [...new Set(blocos.map((x) => x.guardar.trim()).filter((g) => g && g !== "nome" && g !== "email"))];
  const texto = (rotulo: string, extra: { placeholder?: string; ajuda?: string; variaveis?: boolean } = {}) =>
    <CampoDeTexto rotulo={rotulo} valor={b.texto} guardados={guardados} mudar={(v) => por({ texto: v }, "texto")} {...extra} />;

  return (
    <section aria-label={`Editar ${nome}`} className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-2">
        <Icone aria-hidden="true" className="mr-1.5 h-5 w-5 shrink-0 text-muted-foreground" />
        {b.tipo === "inicio" ? <h2 className="vx-titulo-item min-w-0 flex-1 truncate">{nome}</h2>
          : <Input aria-label="Nome do bloco" value={b.titulo} placeholder={nome} maxLength={40} onChange={(e) => por({ titulo: e.target.value }, "titulo")} className="min-w-0 flex-1 border-transparent bg-transparent px-2 font-semibold placeholder:text-foreground hover:border-border" />}
        {b.tipo !== "inicio" && <>
          <BotaoDeIcone aria-label="Duplicar o bloco" icone={<Copy aria-hidden="true" />} onClick={() => { const novo = novoId(); mudar((f) => duplicar(f, id, novo)); escolher(novo); }} />
          <BotaoDeIcone aria-label="Apagar o bloco" icone={<Trash2 aria-hidden="true" />} onClick={() => { mudar((f) => remover(f, [id])); fechar(); }} />
        </>}
        <BotaoDeIcone aria-label="Fechar" icone={<X aria-hidden="true" />} onClick={fechar} />
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        {!(b.tipo === "inicio" && gatilho) && <p className="text-sm text-muted-foreground">{descricao}.</p>}

        {b.tipo === "inicio" && gatilho && <EditorDoGatilho gatilho={gatilho} mudar={(m, campo) => mudar((f) => ({ ...f, gatilho: { ...f.gatilho!, ...m } }), campo && `gatilho:${campo}`)} />}
        {b.tipo === "inicio" && !gatilho && <Escolher rotulo="Quem é atendido" valor={config.publico} mudar={(publico) => mudarConfig({ publico })} opcoes={[["todos", "Todo mundo que escrever"], ["leads", "Só leads e contatos novos"]]} />}
        {/* Quem usou a palavra, comentou ou marcou o perfil pediu o fluxo: ele começa sempre. */}
        {b.tipo === "inicio" && (!gatilho || !pediuDeProposito(gatilho)) && (
          <Escolher rotulo="Depois que o fluxo termina" ajuda={`Até lá, quem escrever espera a equipe.${gatilho ? " Vale também para o WhatsApp." : ""}`} valor={String(config.recomecar_horas)} mudar={(h) => mudarConfig({ recomecar_horas: Number(h) })}
            opcoes={RECOMECOS.map(([h, r]) => [String(h), `Recomeça após ${r}`] as const)} />
        )}
        {b.tipo === "mensagem" && <PartesDoBloco partes={b.partes} mudar={partes} guardados={guardados} minimo={1} canal={canal} />}
        {b.tipo === "pergunta" && <>
          {texto("Pergunta")}
          <PartesDoBloco partes={b.partes} mudar={partes} guardados={guardados} minimo={0} compacto canal={canal} />
        </>}
        {b.tipo === "ia" && <>
          {texto("O que a IA deve fazer aqui", { variaveis: false, placeholder: "Ex.: tire dúvidas e descubra o tamanho, o prazo e a cidade." })}
          <Button type="button" variant="outline" size="sm" onClick={() => abrirAjustes("ia")}>O que ela sabe da empresa</Button>
        </>}
        {b.tipo === "equipe" && <>
          {texto("Aviso à pessoa", { placeholder: config.equipe.texto })}
          <Button type="button" variant="outline" size="sm" onClick={() => abrirAjustes("equipe")}>Quem recebe, tarefa e tag</Button>
        </>}
        {b.tipo === "condicao" && <Escolher rotulo="Separar por" valor={b.condicao} mudar={(condicao) => por({ condicao })}
          opcoes={CONDICOES.filter(([v]) => v !== "segue" || canal === "instagram")} />}
        {b.tipo === "acao" && <>
          <Escolher rotulo="O que fazer" valor={b.acao} mudar={(acao) => por({ acao, valor: "" })} opcoes={[["tag", "Pôr uma tag no contato"], ["negocio", "Colocar numa etapa do funil"], ["tarefa", "Criar uma tarefa"], ["responsavel", "Definir o responsável"]]} />
          {b.acao === "responsavel"
            ? <Escolher rotulo="Pessoa" ajuda="Só muda quem ainda não tem responsável." valor={b.valor} mudar={(valor) => por({ valor })} opcoes={membros.map((m) => [m.id, m.name || m.email || "Sem nome"] as const)} />
            : b.acao === "negocio" ? <Escolher rotulo="Etapa" ajuda="Abre o negócio se a pessoa não tiver um. Quem já passou da etapa não volta." valor={b.valor} mudar={(valor) => por({ valor })} opcoes={etapas} />
            : <Campo rotulo={b.acao === "tag" ? "Tag" : "Tarefa"}><Input value={b.valor} maxLength={b.acao === "tag" ? 40 : 200} onChange={(e) => por({ valor: e.target.value }, "valor")} /></Campo>}
        </>}

        {(b.tipo === "pergunta" || b.tipo === "ia") && <Caminhos b={b} por={por} canal={canal} />}
        {b.tipo === "pergunta" && <Guardar key={id} b={b} por={por} />}
        {(b.tipo === "pergunta" || b.tipo === "ia") && (
          <Escolher rotulo="Se a pessoa não responder" valor={String(b.espera)} mudar={(e) => por({ espera: Number(e) })}
            opcoes={[...new Set([...ESPERAS, b.espera])].sort((x, y) => x - y).map((m) => [String(m), m ? `Seguir por outro caminho após ${duracao(m)}` : "Esperar sem prazo"] as const)} />
        )}

        {saidasDe(b).length > 0 && (
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="float-left mb-3 w-full text-sm font-semibold">Para onde vai</legend>
            {saidasDe(b).map((s) => (
              <Escolher key={s.id} rotulo={s.nome || "Depois"} valor={ligacoes.find((l) => l.de === id && l.saida === s.id)?.para ?? "fim"}
                mudar={(para) => mudar((f) => ligar(f, id, s.id, para === "fim" ? null : para))}
                opcoes={[["fim", s.id === "nao_sabe" ? "Chamar a equipe" : s.id === "outra" && b.caminhos.length ? "Perguntar de novo" : "Terminar"], ...blocos.filter((x) => x.id !== id && x.tipo !== "inicio").map((x) => [x.id, rotuloDoBloco(x)] as const)]} />
            ))}
          </fieldset>
        )}
      </div>
    </section>
  );
}

type Parte = { b: Bloco; por: (m: Partial<Bloco>, campo?: string) => void };

function Caminhos({ b, por, canal }: Parte & { canal: Canal }) {
  const pergunta = b.tipo === "pergunta", botoes = pergunta && b.opcoes, letras = letrasDoBotao(b.caminhos.length, canal);
  const trocar = (id: string, m: { nome?: string; quando?: string }, campo: string) => por({ caminhos: b.caminhos.map((c) => (c.id === id ? { ...c, ...m } : c)) }, `${id}:${campo}`);
  return (
    <fieldset className="space-y-3">
      <legend className="mb-1 text-sm font-semibold">{botoes ? "Botões" : pergunta ? "Conforme a resposta" : "Sai da conversa quando"}</legend>
      {pergunta && <label className="flex items-center gap-2 text-sm"><Switch checked={b.opcoes} onCheckedChange={(opcoes) => por({ opcoes })} />Mostrar como botões</label>}
      {b.caminhos.map((c, i) => (
        <div key={c.id} className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center gap-1">
            <Input aria-label={botoes ? `Botão ${i + 1}` : `Caminho ${i + 1}`} value={c.nome} maxLength={60} placeholder={pergunta ? "Ex.: Quer comprar" : "Ex.: Quer fechar"} onChange={(e) => trocar(c.id, { nome: e.target.value }, "nome")} />
            <BotaoDeIcone aria-label={`Tirar ${botoes ? "o botão" : "o caminho"} ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => por({ caminhos: b.caminhos.filter((x) => x.id !== c.id) })} />
          </div>
          {botoes && c.nome.trim().length > letras && <p className="text-xs text-warning">No botão aparece “{c.nome.trim().slice(0, letras).trim()}”: cabem {letras} letras.</p>}
          <Input aria-label={`Quando seguir pelo caminho ${i + 1}`} value={c.quando} maxLength={300} placeholder={botoes ? "Também vale se escrever: preço, valor" : "Quando: pergunta preço, quer comprar"} onChange={(e) => trocar(c.id, { quando: e.target.value }, "quando")} />
        </div>
      ))}
      {b.caminhos.length < LIMITES.caminhos && <Button type="button" variant="outline" size="sm" onClick={() => por({ caminhos: [...b.caminhos, { id: novoId(), nome: "", quando: "" }] })}><Plus aria-hidden="true" />{botoes ? "Botão" : "Caminho"}</Button>}
      <p className="text-xs text-muted-foreground">{pergunta && !b.caminhos.length ? "Sem nenhum, qualquer resposta segue." : botoes && canal === "instagram" ? "Aparecem embaixo da mensagem, no celular. Quem preferir escrever também é entendido." : botoes ? "No WhatsApp oficial, até 3 viram botões e mais que isso vira uma lista. No número conectado por QR code, saem numerados. Quem preferir escrever também é entendido." : pergunta ? "A IA entende a resposta e escolhe o caminho. Sem a chave da IA, valem as palavras escritas em “Quando”, separadas por vírgula." : "A IA percebe a hora de sair pelo que está escrito aqui."}</p>
    </fieldset>
  );
}

function Guardar({ b, por }: Parte) {
  const outro = b.guardar !== "" && b.guardar !== "nome" && b.guardar !== "email";
  return (
    <div className="space-y-3">
      <Escolher rotulo="Guardar a resposta" valor={outro ? "outro" : b.guardar || "nao"} mudar={(v) => por({ guardar: v === "nao" ? "" : v === "outro" ? "Informação" : v })}
        opcoes={[["nao", "Não guardar"], ["nome", "Como nome do contato"], ["email", "Como e-mail do contato"], ["outro", "Para a equipe ler"]]} />
      {outro && <Campo rotulo="Nome desta informação" ajuda="Vai no resumo da tarefa, e dá para usar nas próximas mensagens."><Input value={b.guardar.trimStart()} maxLength={40} onChange={(e) => por({ guardar: e.target.value.replace(/[{}]/g, "") || " " }, "guardar")} /></Campo>}
    </div>
  );
}
