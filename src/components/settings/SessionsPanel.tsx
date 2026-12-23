/**
 * Sessões ativas: quem está usando, de qual aparelho, com qual conta.
 *
 * Vem de `auth.sessions` via `list_org_sessions()`, porque o schema `auth` não é exposto pela
 * API. Cada pessoa vê as próprias sessões; quem administra vê as da empresa.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HelpCircle, Monitor, Smartphone, Tablet } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais, SeloComPonto } from "@/components/layout/ListaV1";
import { ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { mensagemErro } from "@/lib/erro-supabase";
import { lerUserAgent, tempoRelativo } from "@/lib/user-agent";

type Sessao = {
  session_id: string; user_id: string; pessoa: string; email: string; papel: string;
  user_agent: string | null; ip: string | null; criada_em: string; ultima_atividade: string;
  expira_em: string | null; atual: boolean;
};

const PAPEL: Record<string, string> = { owner: "Proprietário", admin: "Administrador", member: "Comercial" };
const ICONE = { computador: Monitor, celular: Smartphone, tablet: Tablet, desconhecido: HelpCircle };

/** As duas funções não estão nos tipos gerados. `.call`: destacar `supabase.rpc` perde o `this`. */
async function chamar<T>(funcao: string, args?: Record<string, string>): Promise<T> {
  const rpc = supabase.rpc as unknown as (f: string, a?: Record<string, string>) => Promise<{ data: T; error: unknown }>;
  const { data, error } = await rpc.call(supabase, funcao, args);
  if (error) throw error;
  return data;
}

export default function SessionsPanel({ isAdmin }: { isAdmin: boolean }) {
  const { user } = useAuth();
  const agir = useAcao();
  const [encerrando, setEncerrando] = useState<string | null>(null);
  const [saindoDeTudo, setSaindoDeTudo] = useState(false);
  const { data: sessoes, isPending, isError, error, refetch } = useQuery({
    queryKey: ["sessoes", user?.id],
    queryFn: async () => (await chamar<Sessao[] | null>("list_org_sessions")) ?? [],
    enabled: !!user,
    refetchOnMount: "always",
  });

  const encerrar = async (s: Sessao) => {
    setEncerrando(s.session_id);
    const ok = await agir(() => chamar("revoke_session", { _session_id: s.session_id }), {
      ok: s.atual ? undefined : "Sessão encerrada", detalhe: "O aparelho perde o acesso em até uma hora.", erro: "Não foi possível encerrar a sessão",
    });
    setEncerrando(null);
    if (!ok) return;
    // Encerrar a sessão deste aparelho é sair agora.
    if (s.atual) { await supabase.auth.signOut(); window.location.href = "/"; return; }
    void refetch();
  };

  const sairDeTudo = async () => {
    const ok = await agir(async () => { const { error: e } = await supabase.auth.signOut({ scope: "global" }); if (e) throw e; },
      { erro: "Não foi possível sair dos outros aparelhos" });
    if (ok) window.location.href = "/"; else setSaindoDeTudo(false);
  };

  if (isPending) return <LoadingState linhas={4} />;
  if (isError) return <ErrorState titulo="Não foi possível carregar as sessões" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />;
  if (sessoes.length === 0) return <EmptyState icone={Monitor} titulo="Nenhuma sessão registrada" />;

  // Por pessoa: o que importa é "quem está dentro", não uma lista solta de aparelhos.
  const porPessoa = new Map<string, Sessao[]>();
  for (const s of sessoes) porPessoa.set(s.user_id, [...(porPessoa.get(s.user_id) ?? []), s]);

  return (
    <div className="space-y-4">
      {[...porPessoa.entries()].map(([id, lista]) => {
        const p = lista[0];
        const eu = id === user?.id;
        return (
          <Card key={id} className="overflow-hidden">
            <div className="flex items-center gap-3 border-b border-border px-[var(--respiro)] py-3">
              <Iniciais nome={p.pessoa} destaque={eu} />
              <div className="min-w-0">
                <h2 data-traco className="truncate vx-titulo-item">{p.pessoa}{eu && <span className="font-normal text-muted-foreground"> (você)</span>}</h2>
                <p className="truncate text-xs text-muted-foreground">{p.email} · {PAPEL[p.papel] ?? "Sem papel"}</p>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {lista.map((s) => {
                const aparelho = lerUserAgent(s.user_agent);
                const Icone = ICONE[aparelho.tipo];
                return (
                  <li key={s.session_id} className="flex items-center gap-3 px-[var(--respiro)] py-3">
                    <span className="flex w-8 shrink-0 justify-center"><Icone aria-hidden="true" className="h-5 w-5 text-muted-foreground" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        {aparelho.rotulo}{s.atual && <SeloComPonto tom="sucesso">Este aparelho</SeloComPonto>}
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {[`Ativa ${tempoRelativo(s.ultima_atividade)}`, `entrou ${tempoRelativo(s.criada_em)}`, s.ip].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {(eu || isAdmin) && (
                      <Button variant="ghost" size="sm" disabled={encerrando !== null} onClick={() => void encerrar(s)}>{s.atual ? "Sair" : "Encerrar"}</Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}

      <Card className="flex flex-wrap items-center justify-between gap-3 vx-respiro">
        <div className="min-w-0">
          <h2 className="vx-titulo-item">Sair de todos os aparelhos</h2>
          <p className="text-xs text-muted-foreground">Encerra as suas sessões em todo lugar, inclusive aqui. Use se perdeu o celular ou entrou num computador emprestado.</p>
        </div>
        <Button variant="outline" onClick={() => setSaindoDeTudo(true)}>Sair de todos</Button>
      </Card>

      <ConfirmarExclusao aberto={saindoDeTudo} titulo="Sair de todos os aparelhos?" rotulo="Sair de todos" onConfirmar={sairDeTudo} onFechar={() => setSaindoDeTudo(false)}>
        Você vai precisar entrar de novo aqui e em cada aparelho. Quem estiver com a conta aberta perde o acesso em até uma hora.
      </ConfirmarExclusao>
    </div>
  );
}
