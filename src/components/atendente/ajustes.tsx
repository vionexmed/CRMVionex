import { useState } from "react";
import { Plus, Trash2 } from "@/components/icones";
import { AvisoDeDesligado, BarraDeMensagem, BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { LinkExterno } from "@/components/integrations/Passos";
import { useIaNoPlano } from "@/hooks/queries/useIaLigada";
import { useChaveDaIa, useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAcao } from "@/hooks/useAcao";
import { PERGUNTAS_FREQUENTES, type Config } from "@/lib/atendente";
import { CampoDeTexto } from "./CampoDeTexto";
import { Escolher } from "./campos";

/** O que vale para o fluxo inteiro, e não para um bloco: horário, IA e passagem para a equipe. */
type Editor<T> = { v: T; mudar: (m: Partial<T>) => void };

const trocar = <T,>(lista: T[], i: number, m: Partial<T>) => lista.map((x, j) => (j === i ? { ...x, ...m } : x));
const tirar = <T,>(lista: T[], i: number) => lista.filter((_, j) => j !== i);

const FUSOS = [["America/Noronha", "Fernando de Noronha"], ["America/Sao_Paulo", "Brasília"], ["America/Manaus", "Manaus, Cuiabá, Campo Grande"], ["America/Rio_Branco", "Rio Branco"]] as const;
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ORDEM = [1, 2, 3, 4, 5, 6, 0];

export function EditorDoHorario({ v, mudar }: Editor<Config>) {
  const dia = (i: number, m: Partial<Config["horario"][number]>) => mudar({ horario: trocar(v.horario, i, m) });
  return (
    <>
      <Escolher rotulo="Fuso horário" valor={v.fuso} mudar={(fuso) => mudar({ fuso })} opcoes={FUSOS} />
      <fieldset className="min-w-0">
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

// ---------- IA ----------
export function EditorDaIa({ v, mudar }: Editor<Config["ia"]>) {
  return (
    <>
      <ChaveDaIa />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome do atendente"><Input value={v.nome} maxLength={40} placeholder="Ex.: Lia" onChange={(e) => mudar({ nome: e.target.value })} /></Campo>
        <Escolher rotulo="Jeito de falar" valor={v.tom} mudar={(tom) => mudar({ tom })} opcoes={[["cordial", "Cordial"], ["direto", "Direto ao ponto"], ["descontraido", "Descontraído"], ["formal", "Formal"]]} />
        <Escolher rotulo="Qualidade" ajuda="Quanto maior, mais a Anthropic cobra por conversa." valor={v.modelo} mudar={(modelo) => mudar({ modelo })}
          opcoes={[["melhor", "Melhor resposta"], ["equilibrio", "Equilíbrio"], ["economico", "Mais econômica"]]} />
        <Escolher rotulo="Máximo de respostas por dia" ajuda="Em cada conversa. Depois, chama a equipe." valor={String(v.limite)} mudar={(l) => mudar({ limite: Number(l) })}
          opcoes={[...new Set([5, 10, 15, 20, 30, v.limite])].sort((a, b) => a - b).map((n) => [String(n), String(n)] as const)} />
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
        {v.perguntas.length < PERGUNTAS_FREQUENTES && (
          <Button type="button" variant="outline" size="sm" onClick={() => mudar({ perguntas: [...v.perguntas, { pergunta: "", resposta: "" }] })}><Plus aria-hidden="true" />Adicionar pergunta</Button>
        )}
      </fieldset>
      <Campo rotulo="O que ela não pode fazer">
        <Textarea rows={3} maxLength={4000} value={v.regras} placeholder={"Não falar de concorrentes\nNão informar prazo de entrega"} onChange={(e) => mudar({ regras: e.target.value })} />
      </Campo>
    </>
  );
}

function ChaveDaIa() {
  const { data } = useEstadoDoAtendente();
  const gravar = useChaveDaIa();
  const agir = useAcao();
  const [chave, setChave] = useState<string | null>(null);
  const semIa = useIaNoPlano() === false;
  const salvar = async () => {
    if (await agir(() => gravar.mutateAsync(chave!.trim()), { ok: "Chave da IA cadastrada", erro: "Não deu para cadastrar a chave" })) setChave(null);
  };
  if (semIa) return <AvisoDeDesligado recurso="ia" />;
  if (data?.chave && chave === null) {
    return (
      <BarraDeMensagem tom="sucesso" acao={<>
        <Button type="button" variant="ghost" size="sm" onClick={() => setChave("")}>Trocar</Button>
        {data.chave === "propria" && <Button type="button" variant="ghost" size="sm" disabled={gravar.isPending} onClick={() => void agir(() => gravar.mutateAsync(null), { ok: "Chave da IA removida", erro: "Não deu para remover a chave" })}>Remover</Button>}
      </>}>
        {data.chave === "propria" ? "Chave da IA cadastrada." : "Usando a chave da IA cadastrada no Telefone."}
      </BarraDeMensagem>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <Campo rotulo="Chave da IA (Anthropic)" className="flex-1" ajuda={<>É da sua empresa, e o consumo é cobrado nela. Crie em <LinkExterno href="https://platform.claude.com">platform.claude.com</LinkExterno>.</>}>
        <Input type="password" autoComplete="off" className="font-mono" value={chave ?? ""} onChange={(e) => setChave(e.target.value)} />
      </Campo>
      <Button type="button" variant="outline" className="mt-6" disabled={!chave?.trim() || gravar.isPending} onClick={() => void salvar()}>{gravar.isPending ? "Conferindo…" : "Cadastrar"}</Button>
    </div>
  );
}

// ---------- equipe ----------
export function EditorDaEquipe({ v, mudar }: Editor<Config["equipe"]>) {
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
