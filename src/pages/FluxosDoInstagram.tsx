import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Pencil, Plus, Trash2 } from "@/components/icones";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem, ConfirmarExclusao, MenuDeLinha, Metrica, SeDesligado } from "@/components/padrao";
import { GATILHO, resumoDoGatilho, type ModeloDeFluxo } from "@/components/atendente/catalogo";
import { MODELOS_DO_INSTAGRAM } from "@/components/atendente/modelos-do-instagram";
import { ModelosDeFluxo } from "@/components/atendente/ModelosDeFluxo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useIaNoPlano } from "@/hooks/queries/useIaLigada";
import { useAtendente, useEstadoDoAtendente } from "@/hooks/queries/useAtendente";
import { useContaDoInstagram, useCriarFluxoDoInstagram, useExcluirFluxoDoInstagram, useFluxosDoInstagram, useResumoDosFluxos, useSalvarFluxoDoInstagram, type FluxoDoInstagram } from "@/hooks/queries/useFluxosDoInstagram";
import { useAcao } from "@/hooks/useAcao";
import { encobertoPor, lerConfig, problemas, vemDeComentario } from "@/lib/atendente";
import { formatarNumero } from "@/lib/formato";
import { cn } from "@/lib/utils";

const enderecoDe = (id: string) => `/atendimento/fluxo/instagram/${id}`;

/** Os fluxos do Instagram: vários, cada um com o seu gatilho. Clicar abre o quadro. */
export default function FluxosDoInstagram() {
  const { data: fluxos, isPending, isError, refetch } = useFluxosDoInstagram();
  const { data: resumo } = useResumoDosFluxos();
  const { data: conta } = useContaDoInstagram();
  const { data: atendente } = useAtendente();
  const { data: estado } = useEstadoDoAtendente();
  const semIa = useIaNoPlano() === false;
  const criar = useCriarFluxoDoInstagram();
  const salvar = useSalvarFluxoDoInstagram();
  const excluir = useExcluirFluxoDoInstagram();
  const agir = useAcao();
  const navegar = useNavigate();
  const [escolhendo, setEscolhendo] = useState(false);
  const [excluindo, setExcluindo] = useState<FluxoDoInstagram | null>(null);

  const ajustes = useMemo(() => lerConfig(atendente?.config), [atendente?.config]);
  const novo = (m: Pick<ModeloDeFluxo, "nome" | "fluxo">) => agir(async () => navegar(enderecoDe(await criar.mutateAsync({ nome: m.nome === "Em branco" ? "Novo fluxo" : m.nome, fluxo: m.fluxo }))), { erro: "Não deu para criar o fluxo" });
  const apagar = async () => { if (await agir(() => excluir.mutateAsync(excluindo!.id), { ok: "Fluxo excluído", erro: "Não deu para excluir o fluxo" })) setExcluindo(null); };

  if (isError) return <div className="p-4 md:p-6"><ErrorState titulo="Não deu para carregar os fluxos" onTentarNovamente={() => void refetch()} /></div>;
  if (isPending) return <div className="p-4 md:p-6"><LoadingState linhas={6} /></div>;

  const ligados = fluxos.filter((f) => f.ligado);
  const reconectar = <Button variant="ghost" size="sm" asChild><Link to="/settings/integrations">{conta ? "Reconectar" : "Conectar"}</Link></Button>;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6">
        <div data-fiel className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="vx-titulo-painel">{fluxos.length ? "Fluxos do Instagram" : "Comece por um modelo"}</h2>
            <p className="text-sm text-muted-foreground">{fluxos.length ? "Se dois servirem para a mesma mensagem, responde o mais específico." : "Comentário, direct e story respondidos na hora. Tudo pode ser mudado depois."}</p>
          </div>
          {fluxos.length > 0 && <Button onClick={() => setEscolhendo(true)}><Plus aria-hidden="true" />Novo fluxo</Button>}
        </div>
        <SeDesligado recurso="instagram" />
        {conta === null && <BarraDeMensagem tom="atencao" acao={reconectar}>O Instagram da empresa ainda não está conectado.</BarraDeMensagem>}
        {conta && !conta.le_comentarios && fluxos.some((f) => vemDeComentario(f.gatilho)) && <BarraDeMensagem tom="atencao" acao={reconectar}>Reconecte @{conta.username} para o CRM receber os comentários.</BarraDeMensagem>}
        {conta?.ultimo_erro && <BarraDeMensagem tom="perigo" acao={reconectar}>{conta.ultimo_erro}</BarraDeMensagem>}

        {!fluxos.length ? <ModelosDeFluxo className="sm:grid-cols-2" modelos={MODELOS_DO_INSTAGRAM} ocupado={criar.isPending} escolher={(m) => void novo(m)} /> : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card shadow-card">
            {fluxos.map((f) => {
              const { icone: Icone, nome: tipo, cor } = GATILHO[f.gatilho.tipo], r = resumo?.[f.id];
              const faltas = problemas({ ...ajustes, fluxo: f.fluxo }, semIa ? "sem_plano" : estado === undefined || !!estado?.chave), impede = faltas.find((p) => p.bloqueia), falta = impede ?? faltas[0];
              const antes = f.ligado ? encobertoPor(ligados, f) : null;
              const aviso = falta ? { texto: falta.texto, cor: "text-warning" } : antes ? { texto: `Não começa: “${antes.nome}” responde antes.`, cor: "text-warning" } : f.ligado && f.ultimo_erro ? { texto: `A última resposta falhou: ${f.ultimo_erro}`, cor: "text-destructive" } : null;
              return (
                <li key={f.id} className="relative flex items-center gap-3 px-4 py-3.5 transition-colors first:rounded-t-lg last:rounded-b-lg hover:bg-surface-2 sm:gap-4">
                  <span title={tipo} className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", cor)}><Icone aria-hidden="true" filled className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1">
                    {/* O link cobre a linha; o que se clica por cima dele tem `z-10`. */}
                    <h3 className="vx-titulo-item truncate"><Link to={enderecoDe(f.id)} className="outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{f.nome}</Link></h3>
                    <p className="truncate text-sm text-muted-foreground">{resumoDoGatilho(f.gatilho)}</p>
                    {aviso && <p className={cn("mt-0.5 text-sm", aviso.cor)}>{aviso.texto}</p>}
                  </div>
                  {!!r?.disparos && (
                    <div title="Nos últimos 30 dias" className="flex shrink-0 gap-6 text-right max-md:hidden">
                      <Metrica rotulo="Começou" valor={`${formatarNumero(r.disparos)}×`} />
                      <Metrica rotulo="Responderam" valor={r.responderam ? `${Math.round((r.responderam / r.disparos) * 100)}%` : "Ninguém"} />
                    </div>
                  )}
                  <div className="relative z-10 flex shrink-0 items-center gap-1 sm:gap-2">
                    <Switch checked={f.ligado} disabled={salvar.isPending || (!f.ligado && !!impede)} aria-label={`${f.ligado ? "Desligar" : "Ligar"} ${f.nome}`}
                      onCheckedChange={(ligado) => void agir(() => salvar.mutateAsync({ id: f.id, ligado }), { ok: ligado ? "Fluxo ligado" : "Fluxo desligado", erro: "Não deu para mudar o fluxo" })} />
                    <MenuDeLinha rotulo={`Mais ações de ${f.nome}`} acoes={[
                      { rotulo: "Abrir", icone: <Pencil aria-hidden="true" className="h-4 w-4" />, onSelect: () => navegar(enderecoDe(f.id)) },
                      { rotulo: "Duplicar", icone: <Copy aria-hidden="true" className="h-4 w-4" />, onSelect: () => void novo({ nome: `${f.nome.slice(0, 70)} (cópia)`, fluxo: f.fluxo }) },
                      { rotulo: "Excluir", icone: <Trash2 aria-hidden="true" className="h-4 w-4" />, destrutiva: true, onSelect: () => setExcluindo(f) },
                    ]} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={escolhendo} onOpenChange={setEscolhendo}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader><DialogTitle>Novo fluxo</DialogTitle><DialogDescription>Escolha por onde começar. Ele nasce desligado, e tudo pode ser mudado.</DialogDescription></DialogHeader>
          <ModelosDeFluxo className="sm:grid-cols-2" modelos={MODELOS_DO_INSTAGRAM} ocupado={criar.isPending} escolher={(m) => void novo(m)} />
        </DialogContent>
      </Dialog>
      <ConfirmarExclusao aberto={excluindo !== null} titulo={`Excluir o fluxo “${excluindo?.nome ?? ""}”?`} onConfirmar={apagar} onFechar={() => setExcluindo(null)}>
        Quem estiver no meio dele passa a esperar a equipe. As conversas continuam no Atendimento.
      </ConfirmarExclusao>
    </div>
  );
}
