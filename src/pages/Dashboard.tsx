/**
 * Início (rota /dashboard): o que fazer agora.
 *
 * Uma tela só, sem abas e sem números para interpretar. Quem abre o CRM vê quem está
 * esperando resposta, o que vence hoje e o que esfriou, cada um com o botão que resolve. A
 * análise do período mora em Relatórios.
 */
import { useState } from "react";
import { FilaDoDia } from "@/components/inicio/FilaDoDia";
import { ProximosDias, VendasDoMes } from "@/components/inicio/AoLado";
import { PrimeirosPassos } from "@/components/inicio/PrimeirosPassos";
import { SemOrganizacao } from "@/components/layout/SemOrganizacao";
import { Pagina } from "@/components/padrao";
import { AbasSegmentadas } from "@/components/padrao/AbasSegmentadas";
import { useAuth } from "@/contexts/AuthContext";
import { useMembers } from "@/hooks/queries/useMembers";
import { useAbaNaUrl } from "@/hooks/useAbaNaUrl";
import { useOrg } from "@/hooks/useOrg";

const DE_QUEM = ["eu", "equipe"] as const;
const ABAS = [{ valor: "eu", rotulo: "Para mim" }, { valor: "equipe", rotulo: "Da equipe" }];

function saudacao(hora: number): string {
  if (hora < 5) return "Boa noite";
  if (hora < 12) return "Bom dia";
  return hora < 18 ? "Boa tarde" : "Boa noite";
}

export default function Dashboard() {
  const { orgId } = useOrg();
  const { user, profile } = useAuth();
  const { data: membros = [] } = useMembers();
  const [deQuem, setDeQuem] = useAbaNaUrl<(typeof DE_QUEM)[number]>("de", "eu", DE_QUEM);
  const [agora] = useState(() => new Date());
  if (!orgId) return <SemOrganizacao />;

  // Sozinho na empresa, "para mim" e "da equipe" são a mesma lista.
  const emEquipe = membros.length > 1;
  const dono = emEquipe && deQuem === "eu" ? user?.id ?? null : null;
  const nome = profile?.name?.trim().split(/\s+/)[0];
  const data = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(agora);

  return (
    <Pagina
      titulo={`${saudacao(agora.getHours())}${nome ? `, ${nome}` : ""}`}
      subtitulo={data.charAt(0).toUpperCase() + data.slice(1)}
      acao={emEquipe ? <AbasSegmentadas abas={ABAS} valor={deQuem} onChange={setDeQuem} rotulo="De quem" /> : undefined}
      className="mx-auto w-full max-w-6xl"
    >
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-7">
          <PrimeirosPassos />
          <FilaDoDia dono={dono} />
        </div>
        <aside aria-label="Resumo" className="flex min-w-0 flex-col gap-8">
          <VendasDoMes />
          <ProximosDias dono={dono} />
        </aside>
      </div>
    </Pagina>
  );
}
