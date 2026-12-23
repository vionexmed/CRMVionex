import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "@/components/icones";
import { BarraDeMensagem, BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LinkExterno } from "@/components/integrations/Passos";
import { useChaveDaIa, useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAcao } from "@/hooks/useAcao";
import { LIMITES, MAXIMO_POR_DIA, type AcaoDoMenu, type Config } from "@/lib/atendente";
import { CampoDeTexto } from "./CampoDeTexto";

/** Um pedaço da configuração e como mudá-lo. */
type Editor<T> = { v: T; mudar: (m: Partial<T>) => void };

function Escolher<V extends string>({ rotulo, ajuda, valor, mudar, opcoes }: { rotulo: string; ajuda?: string; valor: V; mudar: (v: V) => void; opcoes: readonly (readonly [V, string])[] }) {
  return (
    <Campo rotulo={rotulo} ajuda={ajuda}>
      {(p) => (
        <Select value={valor} onValueChange={(x) => mudar(x as V)}>
          <SelectTrigger {...p}><SelectValue /></SelectTrigger>
          <SelectContent>{opcoes.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </Campo>
  );
}

const trocar = <T,>(lista: T[], i: number, m: Partial<T>) => lista.map((x, j) => (j === i ? { ...x, ...m } : x));
const tirar = <T,>(lista: T[], i: number) => lista.filter((_, j) => j !== i);

// ---------- quem e quando ----------
const FUSOS = [["America/Noronha", "Fernando de Noronha"], ["America/Sao_Paulo", "Brasília"], ["America/Manaus", "Manaus, Cuiabá, Campo Grande"], ["America/Rio_Branco", "Rio Branco"]] as const;
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ORDEM = [1, 2, 3, 4, 5, 6, 0];

export function EditorGeral({ v, mudar }: Editor<Config>) {
  const dia = (i: number, m: Partial<Config["horario"][number]>) => mudar({ horario: trocar(v.horario, i, m) });
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Escolher rotulo="Quem é atendido" valor={v.publico} mudar={(publico) => mudar({ publico })}
          opcoes={[["todos", "Todo mundo que escrever"], ["leads", "Só leads e contatos novos"]]} />
        <Escolher rotulo="Fuso horário" valor={v.fuso} mudar={(fuso) => mudar({ fuso })} opcoes={FUSOS} />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Horário da equipe</legend>
        <ul className="space-y-1.5">
          {ORDEM.map((i) => {
            const h = v.horario[i];
            return (
              <li key={i} className="flex min-h-control items-center gap-3 text-sm">
                <Switch checked={h.aberto} onCheckedChange={(aberto) => dia(i, { aberto })} aria-label={DIAS[i]} />
                <span className="w-16">{DIAS[i]}</span>
                {h.aberto ? <>
                  <Input type="time" aria-label={`${DIAS[i]}, abre às`} value={h.de} onChange={(e) => e.target.value && dia(i, { de: e.target.value })} className="w-32 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1 max-sm:px-1.5" />
                  <span className="text-muted-foreground">às</span>
                  <Input type="time" aria-label={`${DIAS[i]}, fecha às`} value={h.ate} onChange={(e) => e.target.value && dia(i, { ate: e.target.value })} className="w-32 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1 max-sm:px-1.5" />
                </> : <span className="text-muted-foreground">Fechado</span>}
              </li>
            );
          })}
        </ul>
      </fieldset>
    </>
  );
}

// ---------- mensagens ----------
export function EditorBoasVindas({ v, mudar }: Editor<Config["boas_vindas"]>) {
  return (
    <>
      <CampoDeTexto rotulo="Mensagem" valor={v.texto} mudar={(texto) => mudar({ texto })} />
      <Escolher rotulo="Mandar de novo" valor={String(v.dias)} mudar={(d) => mudar({ dias: Number(d) })}
        opcoes={[["1", "Depois de 1 dia sem conversar"], ["7", "Depois de 7 dias sem conversar"], ["30", "Depois de 30 dias sem conversar"], ["365", "Só na primeira vez"]]} />
    </>
  );
}

export function EditorForaDoHorario({ v, mudar }: Editor<Config["fora_do_horario"]>) {
  return <CampoDeTexto rotulo="Mensagem" valor={v.texto} mudar={(texto) => mudar({ texto })} ajuda="Vai uma vez só por período fechado. O horário é o de “Quem e quando”." />;
}

export function EditorRespostas({ v, mudar }: Editor<Config["respostas"]>) {
  return (
    <>
      <ul className="space-y-3">
        {v.itens.map((r, i) => (
          <li key={i} className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex items-end gap-2">
              <Campo rotulo="Se a pessoa escrever" className="flex-1">
                <Input value={r.palavras} maxLength={300} placeholder="preço, valor, quanto custa" onChange={(e) => mudar({ itens: trocar(v.itens, i, { palavras: e.target.value }) })} />
              </Campo>
              <BotaoDeIcone aria-label={`Tirar a resposta ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ itens: tirar(v.itens, i) })} />
            </div>
            <CampoDeTexto rotulo="Responda" linhas={2} variaveis={false} valor={r.texto} mudar={(texto) => mudar({ itens: trocar(v.itens, i, { texto }) })} />
          </li>
        ))}
      </ul>
      {v.itens.length < LIMITES.respostas && (
        <Button type="button" variant="outline" size="sm" onClick={() => mudar({ itens: [...v.itens, { palavras: "", texto: "" }] })}><Plus aria-hidden="true" />{v.itens.length ? "Outra resposta" : "Criar resposta"}</Button>
      )}
    </>
  );
}

const ACOES: readonly (readonly [AcaoDoMenu, string])[] = [["responder", "Responder com um texto"], ["equipe", "Chamar a equipe"], ["ia", "Continuar com a IA"]];
const TEXTO_DA_ACAO: Record<AcaoDoMenu, { rotulo: string; exemplo: string }> = {
  responder: { rotulo: "Resposta", exemplo: "Vazio: chama a equipe." },
  equipe: { rotulo: "Aviso à pessoa", exemplo: "Vazio: usa a mensagem de “Passar para a equipe”." },
  ia: { rotulo: "O que a IA deve fazer", exemplo: "Ex.: pergunte o tamanho do ambiente e a cidade." },
};

export function EditorMenu({ v, mudar }: Editor<Config["menu"]>) {
  const mover = (i: number, para: number) => { const o = [...v.opcoes]; [o[i], o[para]] = [o[para], o[i]]; mudar({ opcoes: o }); };
  return (
    <>
      <CampoDeTexto rotulo="Texto antes das opções" linhas={2} valor={v.texto} mudar={(texto) => mudar({ texto })} ajuda="Quem escrever “menu” recebe as opções de novo." />
      <ol className="space-y-3">
        {v.opcoes.map((o, i) => (
          <li key={i} className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-1">
              <span aria-hidden="true" className="mr-auto grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold tabular-nums">{i + 1}</span>
              <Input aria-label={`Opção ${i + 1}`} value={o.titulo} maxLength={60} placeholder="O que a pessoa lê" className="order-last basis-full sm:order-none sm:ml-1 sm:min-w-0 sm:flex-1 sm:basis-0" onChange={(e) => mudar({ opcoes: trocar(v.opcoes, i, { titulo: e.target.value }) })} />
              <BotaoDeIcone aria-label={`Subir a opção ${i + 1}`} disabled={i === 0} icone={<ArrowUp aria-hidden="true" />} onClick={() => mover(i, i - 1)} />
              <BotaoDeIcone aria-label={`Descer a opção ${i + 1}`} disabled={i === v.opcoes.length - 1} icone={<ArrowDown aria-hidden="true" />} onClick={() => mover(i, i + 1)} />
              <BotaoDeIcone aria-label={`Tirar a opção ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ opcoes: tirar(v.opcoes, i) })} />
            </div>
            <Escolher rotulo="Ao escolher" valor={o.acao} mudar={(acao) => mudar({ opcoes: trocar(v.opcoes, i, { acao }) })} opcoes={ACOES} />
            <Campo rotulo={TEXTO_DA_ACAO[o.acao].rotulo}>
              <Textarea rows={2} maxLength={2000} value={o.texto} placeholder={TEXTO_DA_ACAO[o.acao].exemplo} onChange={(e) => mudar({ opcoes: trocar(v.opcoes, i, { texto: e.target.value }) })} />
            </Campo>
          </li>
        ))}
      </ol>
      {v.opcoes.length < LIMITES.opcoes && (
        <Button type="button" variant="outline" size="sm" onClick={() => mudar({ opcoes: [...v.opcoes, { titulo: "", acao: "responder", texto: "" }] })}><Plus aria-hidden="true" />Outra opção</Button>
      )}
    </>
  );
}

// ---------- IA ----------
export function EditorIa({ v, mudar }: Editor<Config["ia"]>) {
  return (
    <>
      <ChaveDaIa />
      <div className="grid gap-4 sm:grid-cols-2">
        <Escolher rotulo="Quando responde" valor={v.quando} mudar={(quando) => mudar({ quando })} opcoes={[["sempre", "A qualquer hora"], ["fora_do_horario", "Só fora do horário"]]} />
        <Campo rotulo="Nome do atendente"><Input value={v.nome} maxLength={40} placeholder="Ex.: Lia" onChange={(e) => mudar({ nome: e.target.value })} /></Campo>
        <Escolher rotulo="Jeito de falar" valor={v.tom} mudar={(tom) => mudar({ tom })} opcoes={[["cordial", "Cordial"], ["direto", "Direto ao ponto"], ["descontraido", "Descontraído"], ["formal", "Formal"]]} />
        <Escolher rotulo="Qualidade" ajuda="Quanto maior, mais a Anthropic cobra por conversa." valor={v.modelo} mudar={(modelo) => mudar({ modelo })}
          opcoes={[["melhor", "Melhor resposta"], ["equilibrio", "Equilíbrio"], ["economico", "Mais econômica"]]} />
      </div>
      <Campo rotulo="O que ela precisa saber da empresa" ajuda="Ela só responde com o que está aqui. O que não souber, passa para a equipe.">
        <Textarea rows={8} maxLength={20000} value={v.sobre} onChange={(e) => mudar({ sobre: e.target.value })}
          placeholder={"O que vocês vendem e para quem\nPreços que pode informar\nFormas de pagamento e entrega\nEndereço e como chegar"} />
      </Campo>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Perguntas frequentes</legend>
        <ul className="space-y-2">
          {v.perguntas.map((p, i) => (
            <li key={i} className="flex items-start gap-2 rounded-lg border border-border p-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Input aria-label={`Pergunta ${i + 1}`} value={p.pergunta} maxLength={300} placeholder="Pergunta" onChange={(e) => mudar({ perguntas: trocar(v.perguntas, i, { pergunta: e.target.value }) })} />
                <Textarea aria-label={`Resposta da pergunta ${i + 1}`} rows={2} maxLength={1500} value={p.resposta} placeholder="Resposta" onChange={(e) => mudar({ perguntas: trocar(v.perguntas, i, { resposta: e.target.value }) })} />
              </div>
              <BotaoDeIcone aria-label={`Tirar a pergunta ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ perguntas: tirar(v.perguntas, i) })} />
            </li>
          ))}
        </ul>
        {v.perguntas.length < LIMITES.perguntas && (
          <Button type="button" variant="outline" size="sm" onClick={() => mudar({ perguntas: [...v.perguntas, { pergunta: "", resposta: "" }] })}><Plus aria-hidden="true" />Adicionar pergunta</Button>
        )}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">O que ela deve descobrir antes de passar</legend>
        <ul className="space-y-2">
          {v.coletar.map((c, i) => (
            <li key={i} className="flex items-center gap-2">
              <Input aria-label={`Descobrir ${i + 1}`} value={c} maxLength={120} placeholder="Ex.: cidade, prazo, orçamento" onChange={(e) => mudar({ coletar: v.coletar.map((x, j) => (j === i ? e.target.value : x)) })} />
              <BotaoDeIcone aria-label={`Tirar o item ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ coletar: tirar(v.coletar, i) })} />
            </li>
          ))}
        </ul>
        {v.coletar.length < LIMITES.coletar && (
          <Button type="button" variant="outline" size="sm" onClick={() => mudar({ coletar: [...v.coletar, ""] })}><Plus aria-hidden="true" />Adicionar</Button>
        )}
      </fieldset>
      <Campo rotulo="O que ela não pode fazer">
        <Textarea rows={3} maxLength={4000} value={v.regras} placeholder={"Não falar de concorrentes\nNão informar prazo de entrega"} onChange={(e) => mudar({ regras: e.target.value })} />
      </Campo>
      <Escolher rotulo="Máximo de respostas por conversa, em um dia" ajuda="Ao chegar no máximo, chama a equipe." valor={String(v.limite)} mudar={(l) => mudar({ limite: Number(l) })}
        opcoes={[...new Set([5, 10, 15, 20, MAXIMO_POR_DIA, v.limite])].sort((a, b) => a - b).map((n) => [String(n), String(n)] as const)} />
    </>
  );
}

function ChaveDaIa() {
  const { data } = useEstadoDoAtendente();
  const gravar = useChaveDaIa();
  const agir = useAcao();
  const [chave, setChave] = useState<string | null>(null);
  const salvar = async () => {
    if (await agir(() => gravar.mutateAsync(chave!.trim()), { ok: "Chave da IA cadastrada", erro: "Não foi possível cadastrar a chave" })) setChave(null);
  };
  if (data?.chave && chave === null) {
    return (
      <BarraDeMensagem tom="sucesso" acao={<>
        <Button type="button" variant="ghost" size="sm" onClick={() => setChave("")}>Trocar</Button>
        {data.chave === "propria" && <Button type="button" variant="ghost" size="sm" disabled={gravar.isPending} onClick={() => void agir(() => gravar.mutateAsync(null), { ok: "Chave da IA removida", erro: "Não foi possível remover a chave" })}>Remover</Button>}
      </>}>
        {data.chave === "propria" ? "Chave da IA cadastrada." : "Usando a chave da IA cadastrada no Telefone."}
      </BarraDeMensagem>
    );
  }
  return (
    <div className="flex items-end gap-2">
      <Campo rotulo="Chave da IA (Anthropic)" className="flex-1" ajuda={<>É da sua empresa, e o consumo é cobrado nela. Crie em <LinkExterno href="https://platform.claude.com">platform.claude.com</LinkExterno>.</>}>
        <Input type="password" autoComplete="off" className="font-mono" value={chave ?? ""} onChange={(e) => setChave(e.target.value)} />
      </Campo>
      <Button type="button" variant="outline" className="mb-5" disabled={!chave?.trim() || gravar.isPending} onClick={() => void salvar()}>{gravar.isPending ? "Conferindo…" : "Cadastrar"}</Button>
    </div>
  );
}

// ---------- equipe ----------
export function EditorEquipe({ v, mudar }: Editor<Config["equipe"]>) {
  const { data: membros = [] } = useMembers();
  const para = v.para === "responsavel" || membros.some((m) => m.id === v.para) ? v.para : "responsavel";
  return (
    <>
      <Campo rotulo="Palavras que chamam a equipe" ajuda="Separadas por vírgula. A IA também chama quando não sabe responder.">
        <Input value={v.palavras} maxLength={300} onChange={(e) => mudar({ palavras: e.target.value })} />
      </Campo>
      <CampoDeTexto rotulo="Mensagem ao passar" linhas={2} valor={v.texto} mudar={(texto) => mudar({ texto })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Escolher rotulo="Contato sem responsável fica com" valor={para} mudar={(x) => mudar({ para: x })}
          opcoes={[["responsavel", "Ninguém, até alguém responder"], ...membros.map((m) => [m.id, m.name || m.email || "Sem nome"] as const)]} />
        <Escolher rotulo="O atendente volta a responder" valor={String(v.pausa_horas)} mudar={(h) => mudar({ pausa_horas: Number(h) })}
          opcoes={[["2", "2 horas"], ["12", "12 horas"], ["24", "1 dia"], ["72", "3 dias"], ["168", "7 dias"], ["720", "30 dias"]].map(([h, r]) => [h, `${r} depois da equipe`] as const)} />
        <Campo rotulo="Tag no contato" ajuda="Vazio: nenhuma."><Input value={v.tag} maxLength={40} onChange={(e) => mudar({ tag: e.target.value })} /></Campo>
      </div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={v.tarefa} onCheckedChange={(x) => mudar({ tarefa: x === true })} />Criar uma tarefa com o resumo da conversa</label>
    </>
  );
}
