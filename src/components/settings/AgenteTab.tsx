import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem, EscolhaEmCartoes } from "@/components/padrao";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useIaNoPlano } from "@/hooks/queries/useIaLigada";
import { useAcao } from "@/hooks/useAcao";
import { agenteApi, type QuemAltera } from "@/lib/api/agente";

const OPCOES: { valor: QuemAltera; rotulo: string; descricao: string }[] = [
  { valor: "todos", rotulo: "Toda a equipe", descricao: "Cada pessoa altera só o que já pode alterar no CRM" },
  { valor: "administradores", rotulo: "Só administradores", descricao: "Os outros perguntam e consultam" },
  { valor: "ninguem", rotulo: "Ninguém", descricao: "O agente só responde" },
];

/** A chave do administrador: quem pode mandar o agente alterar dados. Perguntar, todos podem. */
export function AgenteTab({ orgId }: { orgId: string | null }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const ligada = useIaNoPlano();
  const chave = ["agente", "quem-altera", orgId];
  const { data, isError, refetch } = useQuery({ queryKey: chave, enabled: !!orgId && !!ligada, queryFn: () => agenteApi.quemAltera(orgId!) });

  if (ligada === false) return <BarraDeMensagem>O agente de IA não faz parte do plano da sua empresa.</BarraDeMensagem>;
  if (isError) return <ErrorState titulo="Não foi possível carregar esta configuração" onTentarNovamente={() => void refetch()} />;
  if (!data) return <LoadingState linhas={3} />;

  const escolher = async (quem: QuemAltera) => {
    if (quem === data) return;
    cache.setQueryData(chave, quem);
    if (!(await agir(() => agenteApi.definirQuemAltera(quem), { ok: "Configuração salva", erro: "Não foi possível salvar" }))) cache.setQueryData(chave, data);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Quem pode alterar dados pelo agente</CardTitle>
        <CardDescription>Criar tarefas e orçamentos e mudar negócios de etapa. Ele sempre pede a confirmação da pessoa antes, e nunca exclui nada nem envia mensagem sozinho.</CardDescription>
      </CardHeader>
      <CardContent><EscolhaEmCartoes rotulo="Quem pode alterar dados pelo agente" valor={data} onChange={(v) => void escolher(v)} opcoes={OPCOES} /></CardContent>
    </Card>
  );
}
