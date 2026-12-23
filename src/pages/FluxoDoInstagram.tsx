import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ReactFlowProvider } from "@xyflow/react";
import { ArrowLeft, Instagram } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { BarraDeMensagem } from "@/components/padrao";
import { Construtor } from "@/components/atendente/Construtor";
import { MODELOS_DO_INSTAGRAM } from "@/components/atendente/modelos-do-instagram";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useAtendente } from "@/hooks/queries/useAtendente";
import { useContaDoInstagram, useFluxoDoInstagram, useSalvarFluxoDoInstagram, type AjustesComuns, type FluxoDoInstagram as Gravado } from "@/hooks/queries/useFluxosDoInstagram";
import { useAcao } from "@/hooks/useAcao";
import { lerConfig, vemDeComentario, type Config } from "@/lib/atendente";
import { useTituloDaAba } from "@/lib/titulo-da-aba";

const LISTA = "/atendimento/fluxo/instagram";
const comuns = ({ fuso, horario, recomecar_horas, ia, equipe }: Config): AjustesComuns => ({ fuso, horario, recomecar_horas, ia, equipe });

/** Um fluxo do Instagram no quadro. Horário, IA e equipe são os mesmos do WhatsApp: são da empresa. */
export default function FluxoDoInstagram() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const fluxo = useFluxoDoInstagram(id), atendente = useAtendente();
  if (fluxo.isError || atendente.isError) return <div className="p-4 md:p-6"><ErrorState titulo="Não foi possível carregar o fluxo" onTentarNovamente={() => { void fluxo.refetch(); void atendente.refetch(); }} /></div>;
  if (fluxo.isPending || atendente.isPending) return <div className="p-4 md:p-6"><LoadingState linhas={6} /></div>;
  if (!fluxo.data) return <EmptyState icone={Instagram} titulo="Este fluxo não existe mais" acao={<Button variant="outline" asChild><Link to={LISTA}>Ver os fluxos</Link></Button>} />;
  return <ReactFlowProvider key={id}><Editor fluxo={fluxo.data} gravado={atendente.data} eu={user?.id ?? ""} /></ReactFlowProvider>;
}

function Editor({ fluxo: f, gravado, eu }: { fluxo: Gravado; gravado: ReturnType<typeof useAtendente>["data"]; eu: string }) {
  const { data: conta } = useContaDoInstagram();
  const salvar = useSalvarFluxoDoInstagram();
  const agir = useAcao();
  const [nome, setNome] = useState(f.nome);
  const doWhatsApp = useMemo(() => lerConfig(gravado?.config), [gravado?.config]);
  const salva = useMemo((): Config => ({ ...doWhatsApp, publico: "todos", fluxo: f.fluxo }), [doWhatsApp, f.fluxo]);
  useTituloDaAba(f.nome);

  const renomear = async () => {
    const novo = nome.trim();
    if (!novo || novo === f.nome) { setNome(f.nome); return; }
    if (!await agir(() => salvar.mutateAsync({ id: f.id, nome: novo }), { erro: "Não foi possível mudar o nome" })) setNome(f.nome);
  };
  const conectar = <Button variant="ghost" size="sm" asChild><Link to="/settings/integrations">{conta ? "Reconectar" : "Conectar"}</Link></Button>;
  return (
    <Construtor
      salva={salva} rascunho={`fluxo:${eu}:${f.id}`} modelos={MODELOS_DO_INSTAGRAM} ligado={f.ligado} salvando={salvar.isPending}
      gravar={(ligado, c) => {
        const mudou = JSON.stringify(comuns(c)) !== JSON.stringify(comuns(salva));
        return salvar.mutateAsync({ id: f.id, ligado, fluxo: c.fluxo, ...(mudou ? { ajustes: { doWhatsApp, novos: comuns(c) } } : {}) });
      }}
      antes={<>
        <Button variant="ghost" size="icon" className="shrink-0" asChild><Link to={LISTA} aria-label="Voltar para os fluxos do Instagram"><ArrowLeft aria-hidden="true" /></Link></Button>
        <Input data-traco aria-label="Nome do fluxo" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} onBlur={() => void renomear()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          className="w-56 shrink-0 border-transparent bg-transparent px-2 font-semibold hover:border-border max-sm:w-40" />
      </>}
      recados={[
        conta === null && <BarraDeMensagem key="conta" tom="atencao" acao={conectar}>O Instagram da empresa ainda não está conectado.</BarraDeMensagem>,
        conta && !conta.le_comentarios && vemDeComentario(f.gatilho) && <BarraDeMensagem key="comentarios" tom="atencao" acao={conectar}>Reconecte @{conta.username} para o CRM receber os comentários.</BarraDeMensagem>,
        f.ligado && f.ultimo_erro && <BarraDeMensagem key="erro" tom="perigo">A última resposta falhou: {f.ultimo_erro}</BarraDeMensagem>,
      ]}
    />
  );
}
