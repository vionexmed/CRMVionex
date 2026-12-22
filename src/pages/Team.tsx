import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "@/components/icones";
import { ConvidarPessoa } from "@/components/equipe/ConvidarPessoa";
import { Equipes } from "@/components/equipe/Equipes";
import { Papeis } from "@/components/equipe/Papeis";
import { Pessoas } from "@/components/equipe/Pessoas";
import { ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { PageTabs } from "@/components/layout/PageTabs";
import { TelaDaSecao } from "@/components/settings/ConfiguracoesLayout";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { membersKeys } from "@/hooks/queries/useMembers";
import { equipeKey, useEquipe } from "@/hooks/queries/useEquipe";
import { useAbaNaUrl } from "@/hooks/useAbaNaUrl";
import { useOrg } from "@/hooks/useOrg";

const ABAS = ["pessoas", "papeis", "equipes"] as const;

export default function Team() {
  const { user, role, isAdmin } = useAuth();
  const { orgId } = useOrg();
  const cache = useQueryClient();
  const { data, isPending, isError, refetch } = useEquipe();
  const [aba, setAba] = useAbaNaUrl("aba", "pessoas", ABAS);
  const [convidando, setConvidando] = useState(false);

  // Os seletores de responsável leem outra lista: sem isto, quem saiu continuava neles.
  const reler = () => {
    void cache.invalidateQueries({ queryKey: equipeKey(orgId ?? "") });
    void cache.invalidateQueries({ queryKey: membersKeys.all(orgId ?? "") });
  };

  return (
    <TelaDaSecao actions={isAdmin && orgId ? <Button onClick={() => setConvidando(true)}><UserPlus aria-hidden="true" />Convidar</Button> : undefined}>
      {isError ? <ErrorState titulo="Não foi possível carregar a equipe" onTentarNovamente={() => void refetch()} />
        : isPending || !orgId ? <LoadingState linhas={5} />
        : (
          <Tabs value={aba} onValueChange={(v) => setAba(v as (typeof ABAS)[number])}>
            <PageTabs abas={[{ valor: "pessoas", rotulo: "Pessoas" }, { valor: "papeis", rotulo: "Papéis" }, { valor: "equipes", rotulo: "Equipes" }]} />
            <TabsContent value="pessoas" className="mt-4">
              <Pessoas orgId={orgId} pessoas={data.pessoas} convites={data.convites} euId={user?.id} isOwner={role === "owner"} isAdmin={isAdmin} reler={reler} />
            </TabsContent>
            <TabsContent value="papeis" className="mt-4"><Papeis /></TabsContent>
            <TabsContent value="equipes" className="mt-4 space-y-4">
              <Equipes orgId={orgId} equipes={data.equipes} vinculos={data.vinculos} pessoas={data.pessoas} isAdmin={isAdmin} reler={reler} />
            </TabsContent>
          </Tabs>
        )}
      {orgId && <ConvidarPessoa orgId={orgId} aberto={convidando} onFechar={() => setConvidando(false)} onConvidada={reler} />}
    </TelaDaSecao>
  );
}
