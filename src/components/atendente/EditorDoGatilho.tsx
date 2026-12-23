import { Check, Image, Plus, RefreshCw, Trash2, X } from "@/components/icones";
import { BarraDeMensagem, BotaoDeIcone, Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicacoesDoInstagram } from "@/hooks/queries/useFluxosDoInstagram";
import { LIMITES_DO_GATILHO, temPalavras, vemDeComentario, type Gatilho } from "@/lib/atendente";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";
import { CampoDeTexto } from "./CampoDeTexto";
import { GATILHO } from "./catalogo";
import { Escolher } from "./campos";

/** Com o que o fluxo do Instagram começa: o tipo, as palavras, em quais publicações e o que responder em público. */
export function EditorDoGatilho({ gatilho: g, mudar }: { gatilho: Gatilho; mudar: (m: Partial<Gatilho>, campo?: string) => void }) {
  const resposta = (i: number, texto: string) => mudar({ respostas: g.respostas.map((r, j) => (j === i ? texto : r)) }, `resposta:${i}`);
  return (
    <>
      <Escolher rotulo="Começa quando a pessoa" valor={g.tipo} mudar={(tipo) => mudar({ tipo })}
        opcoes={(["comentario", "direct", "story_resposta", "story_mencao", "live"] as const).map((t) => [t, GATILHO[t].descricao] as const)} />
      {temPalavras(g.tipo) && (
        <Campo rotulo="Só se escrever" ajuda="Separe por vírgula: quero, preço, 🔥. Vazio: qualquer texto.">
          <Input value={g.palavras} maxLength={500} placeholder="Ex.: quero, eu quero, link" onChange={(e) => mudar({ palavras: e.target.value }, "palavras")} />
        </Campo>
      )}
      {g.tipo === "comentario" && <Publicacoes escolhidas={g.publicacoes} mudar={(publicacoes) => mudar({ publicacoes })} />}
      {g.tipo === "comentario" && (
        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Resposta pública ao comentário</legend>
          {g.respostas.map((r, i) => (
            <div key={i} className="flex items-start gap-1">
              <div className="min-w-0 flex-1"><CampoDeTexto rotulo={`Resposta ${i + 1}`} linhas={2} valor={r} variaveis={false} placeholder="Ex.: Te mandei no direct! 💙" mudar={(t) => resposta(i, t)} /></div>
              <BotaoDeIcone className="mt-6" aria-label={`Tirar a resposta ${i + 1}`} icone={<Trash2 aria-hidden="true" />} onClick={() => mudar({ respostas: g.respostas.filter((_, j) => j !== i) })} />
            </div>
          ))}
          {g.respostas.length < LIMITES_DO_GATILHO.respostas && <Button type="button" variant="outline" size="sm" onClick={() => mudar({ respostas: [...g.respostas, ""] })}><Plus aria-hidden="true" />{g.respostas.length ? "Outra versão" : "Responder em público"}</Button>}
          <p className="text-xs text-muted-foreground">{g.respostas.length > 1 ? "Sai uma por comentário, sorteada." : "Escreva mais de uma versão: o Instagram trata texto repetido como spam."}</p>
        </fieldset>
      )}
      {vemDeComentario(g) && <BarraDeMensagem>O Instagram deixa mandar <strong className="font-semibold">uma</strong> mensagem de texto a quem comentou. O resto do fluxo segue quando a pessoa responder, então termine a primeira com um botão.</BarraDeMensagem>}
      {g.tipo === "story_mencao" && <BarraDeMensagem>Só chega quando a pessoa marca o @ do perfil. Quem reposta sem marcar, o Instagram não avisa.</BarraDeMensagem>}
    </>
  );
}

function Publicacoes({ escolhidas, mudar }: { escolhidas: Gatilho["publicacoes"]; mudar: (p: Gatilho["publicacoes"]) => void }) {
  const algumas = escolhidas.length > 0;
  const { data, isPending, isError, error, isFetching, refetch } = usePublicacoesDoInstagram();
  const marcada = (id: string) => escolhidas.some((p) => p.id === id);
  const cheia = escolhidas.length >= LIMITES_DO_GATILHO.publicacoes;
  // Publicação antiga ou apagada não vem na lista, e continua escolhida até alguém tirar.
  const foraDaLista = data ? escolhidas.filter((p) => !data.some((x) => x.id === p.id)) : [];
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 flex w-full items-center text-sm font-semibold">
        <span className="flex-1">{algumas ? `Em ${escolhidas.length === 1 ? "1 publicação" : `${escolhidas.length} publicações`}` : "Em qualquer publicação"}</span>
        {algumas && <Button type="button" variant="ghost" size="sm" onClick={() => mudar([])}>Usar em todas</Button>}
      </legend>
      {isPending ? <div className="grid grid-cols-4 gap-2" aria-busy="true"><span className="sr-only">Carregando as publicações…</span>{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-md" />)}</div>
        : isError ? <BarraDeMensagem tom="atencao" acao={<Button type="button" variant="ghost" size="sm" disabled={isFetching} onClick={() => void refetch()}>Tentar de novo</Button>}>{mensagemErro(error)}</BarraDeMensagem>
        : data.length === 0 ? <p className="text-sm text-muted-foreground">O perfil ainda não tem publicações.</p> : (
          <ul className="grid max-h-72 grid-cols-4 gap-2 overflow-y-auto p-0.5">
            {data.map((p) => {
              const sim = marcada(p.id);
              return (
                <li key={p.id}>
                  <button type="button" aria-pressed={sim} disabled={!sim && cheia} title={p.legenda || p.tipo} aria-label={`${p.tipo}: ${p.legenda || "sem legenda"}`}
                    onClick={() => mudar(sim ? escolhidas.filter((x) => x.id !== p.id) : [...escolhidas, { id: p.id, legenda: p.legenda }])}
                    className={cn("relative grid aspect-square w-full place-items-center overflow-hidden rounded-md bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", sim && "ring-2 ring-primary ring-offset-1 ring-offset-card")}>
                    {p.foto ? <img src={p.foto} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Image aria-hidden="true" className="h-5 w-5 text-muted-foreground" />}
                    {sim && <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-primary-fill text-primary-foreground"><Check aria-hidden="true" className="h-3 w-3" /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      {foraDaLista.length > 0 && (
        <ul className="space-y-1">{foraDaLista.map((p) => (
          <li key={p.id} className="flex items-center gap-1 text-sm"><span className="min-w-0 flex-1 truncate">{p.legenda || "Publicação antiga"}</span><BotaoDeIcone aria-label={`Tirar ${p.legenda || "a publicação antiga"}`} icone={<X aria-hidden="true" />} onClick={() => mudar(escolhidas.filter((x) => x.id !== p.id))} /></li>
        ))}</ul>
      )}
      <div className="flex items-center gap-1">
        <p className="flex-1 text-xs text-muted-foreground">{algumas ? "Só os comentários delas começam o fluxo." : "Vale também para as próximas. Toque para escolher só algumas."}</p>
        {!isPending && !isError && <BotaoDeIcone aria-label="Buscar publicações novas" icone={<RefreshCw aria-hidden="true" className={cn(isFetching && "animate-spin")} />} disabled={isFetching} onClick={() => void refetch()} />}
      </div>
    </fieldset>
  );
}
