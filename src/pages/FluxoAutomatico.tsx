import { Link } from "react-router-dom";
import { useMemo } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { AvisoDeDesligado, BarraDeMensagem } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Construtor } from "@/components/atendente/Construtor";
import { useAuth } from "@/contexts/AuthContext";
import { useRecursoDesligado } from "@/hooks/queries/useAcesso";
import { useAtendente, useSalvarAtendente } from "@/hooks/queries/useAtendente";
import { useCanaisConectados } from "@/hooks/queries/useAtendimento";
import { lerConfig, MODELOS } from "@/lib/atendente";
import { formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";

/**
 * O fluxo automático do WhatsApp: um só, que começa com qualquer mensagem. O que cada bloco faz
 * está em `lib/atendente`, que é o mesmo código do servidor.
 */
export default function FluxoAutomatico() {
  const { data, isPending, isError, refetch } = useAtendente();
  if (isError) return <div className="p-4 md:p-6"><ErrorState titulo="Não deu para carregar o fluxo" onTentarNovamente={() => void refetch()} /></div>;
  if (isPending) return <div className="p-4 md:p-6"><LoadingState linhas={6} /></div>;
  return <ReactFlowProvider><DoWhatsApp gravado={data} /></ReactFlowProvider>;
}

function DoWhatsApp({ gravado }: { gravado: ReturnType<typeof useAtendente>["data"] }) {
  const { user } = useAuth();
  const { data: canais } = useCanaisConectados();
  const salvar = useSalvarAtendente();
  const salva = useMemo(() => lerConfig(gravado?.config), [gravado?.config]);
  const ligado = gravado?.ligado ?? false;
  const desligado = useRecursoDesligado("whatsapp");
  return (
    <Construtor
      salva={salva} rascunho={`fluxo:${user?.id ?? ""}`} modelos={MODELOS} ligado={ligado} salvando={salvar.isPending}
      gravar={(proximo, config) => salvar.mutateAsync({ ligado: proximo, config })}
      situacao={ligado && !!gravado?.respostas && `${formatarNumero(gravado.respostas)} ${pluralizar(gravado.respostas, "mensagem", "mensagens")}, a última ${formatarTempoRelativo(gravado.ultima_em)}`}
      recados={[
        desligado && <AvisoDeDesligado key="desligado" recurso="whatsapp" />,
        canais?.whatsapp === false && <BarraDeMensagem key="conta" tom="atencao" acao={<Button variant="ghost" size="sm" asChild><Link to="/settings/integrations">Conectar</Link></Button>}>O WhatsApp da empresa ainda não está conectado.</BarraDeMensagem>,
        ligado && gravado?.ultimo_erro && <BarraDeMensagem key="erro" tom="perigo">A última resposta falhou: {gravado.ultimo_erro}</BarraDeMensagem>,
      ]}
    />
  );
}
