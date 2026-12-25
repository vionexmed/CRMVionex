import { RankingEmBarras } from "@/components/dashboard/svg/RankingEmBarras";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { Progress } from "@/components/ui/progress";
import { useEmpresaCliente } from "@/hooks/queries/usePlataforma";
import type { DetalheDaEmpresa, EmpresaCliente } from "@/lib/api/plataforma";
import { mensagemErro } from "@/lib/erro-supabase";
import { formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";

const PAPEL: Record<string, string> = { owner: "Proprietário", admin: "Administrador", member: "Membro" };
const CANAIS: [keyof DetalheDaEmpresa["uso"], string][] = [["whatsapp", "Mensagens no WhatsApp"], ["instagram", "Mensagens no Instagram"], ["email", "E-mails"], ["ligacao", "Ligações"], ["orcamento", "Orçamentos"]];

/** Quanto a empresa usa o CRM, e quem dela usa. */
export function AbaDoUso({ empresa: e }: { empresa: EmpresaCliente }) {
  const { data, isError, error, refetch } = useEmpresaCliente(e.id);
  const numeros: [string, number][] = [["contato", e.contatos], ["negócio", e.negocios], ["pessoa", e.pessoas]];
  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        {numeros.filter(([, n]) => n > 0).map(([um, n]) => (
          <div key={um} className="flex min-w-0 flex-col-reverse rounded-lg bg-secondary p-4">
            <dt className="text-xs text-muted-foreground">{pluralizar(n, um)}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{formatarNumero(n)}</dd>
          </div>
        ))}
      </dl>
      {isError ? <ErrorState titulo="Não deu para carregar o resto" descricao={mensagemErro(error)} onTentarNovamente={() => void refetch()} />
        : !data ? <LoadingState linhas={5} /> : <Detalhes detalhe={data} empresa={e} />}
    </>
  );
}

function Detalhes({ detalhe: { uso, pessoas }, empresa: e }: { detalhe: DetalheDaEmpresa; empresa: EmpresaCliente }) {
  const canais = CANAIS.map(([k, nome]) => ({ nome, valor: uso[k] })).filter((c) => c.valor > 0);
  return (
    <>
      <section>
        <h3 className="vx-titulo-secao mb-3">Nos últimos 30 dias</h3>
        {canais.length ? <RankingEmBarras itens={canais} /> : <p className="text-sm text-muted-foreground">Nenhuma mensagem, ligação ou orçamento.</p>}
      </section>
      {e.ia && (
        <section>
          <h3 className="vx-titulo-secao mb-3">IA neste mês</h3>
          <div className="space-y-4">
            <Limite rotulo="Sugestões" usou={e.usou_sugestoes} limite={e.limite_sugestoes} />
            <Limite rotulo="Perguntas ao agente" usou={e.usou_agente} limite={e.limite_agente} />
          </div>
        </section>
      )}
      {pessoas.length > 0 && (
        <section>
          <h3 className="vx-titulo-secao">Pessoas</h3>
          <ul className="mt-2 divide-y divide-border">
            {pessoas.map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2.5">
                <Iniciais nome={p.nome || p.email} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{p.nome || p.email}</p>
                  <p className="truncate text-xs text-muted-foreground">{[PAPEL[p.papel ?? ""], p.nome && p.email].filter(Boolean).join(", ")}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{p.ultimo_acesso ? formatarTempoRelativo(p.ultimo_acesso) : "Nunca entrou"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Limite({ rotulo, usou, limite }: { rotulo: string; usou: number; limite: number }) {
  const parte = limite > 0 ? Math.min(100, (usou / limite) * 100) : 100;
  return (
    <div>
      <p className="mb-1.5 flex justify-between gap-3 text-sm"><span>{rotulo}</span><span className="tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">{formatarNumero(usou)}</span> de {formatarNumero(limite)}</span></p>
      <Progress value={parte} aria-label={rotulo} className="h-2" />
    </div>
  );
}
