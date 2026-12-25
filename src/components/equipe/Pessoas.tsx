import { useState } from "react";
import { Trash2 } from "@/components/icones";
import { RemoverPessoa } from "@/components/equipe/RemoverPessoa";
import { PAPEIS } from "@/components/equipe/papeis-e-permissoes";
import { Iniciais, SeloComPonto } from "@/components/layout/ListaV1";
import { BarraDeMensagem, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Papel, Pessoa } from "@/hooks/queries/useEquipe";
import { cn } from "@/lib/utils";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import { formatarData } from "@/lib/formato";

type Convite = { id: string; email: string; role: string | null; created_at: string | null };

const nomeDoPapel = (papel: string | null) => PAPEIS.find((p) => p.valor === papel)?.rotulo ?? "Comercial";

const LINHA = "max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-3 max-sm:py-3";
const CELULA = "max-sm:!h-auto max-sm:!border-0 max-sm:!p-0";

function Identidade({ nome, detalhe, eu }: { nome: string; detalhe: string; eu?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Iniciais nome={nome} destaque={eu} />
      <div className="min-w-0">
        <p className="truncate font-semibold">{nome}{eu && <span className="font-normal text-muted-foreground"> (você)</span>}</p>
        <p className="truncate text-xs text-muted-foreground">{detalhe}</p>
      </div>
    </div>
  );
}

/**
 * Quem já usa e quem foi convidado, na mesma lista: convite aberto é uma pessoa a caminho.
 *
 * Papel e rodízio de leads são só do proprietário; o administrador remove quem está abaixo dele.
 * A regra é do banco (`remove_org_member`), e a tela só a respeita.
 */
export function Pessoas({ orgId, pessoas, convites, euId, isOwner, isAdmin, reler }: {
  orgId: string;
  pessoas: Pessoa[];
  convites: Convite[];
  euId?: string;
  isOwner: boolean;
  isAdmin: boolean;
  reler: () => void;
}) {
  const agir = useAcao();
  const [removendo, setRemovendo] = useState<Pessoa | null>(null);
  const [cancelando, setCancelando] = useState<Convite | null>(null);

  const podeRemover = (p: Pessoa) => p.id !== euId && (isOwner || (isAdmin && p.papel === "member"));

  const mudar = async (p: Pessoa, mudanca: { role: Papel } | { receives_leads: boolean }) => {
    await agir(() => gravar(supabase.from("user_roles").update(mudanca).eq("user_id", p.id).eq("org_id", orgId)),
      { ok: "role" in mudanca ? `${p.nome} agora é ${nomeDoPapel(mudanca.role)}` : undefined, erro: "Não deu para salvar a mudança" });
    reler();
  };

  const cancelar = async () => {
    if (!cancelando) return;
    await agir(() => gravar(supabase.from("invitations").delete().eq("id", cancelando.id)), { ok: "Convite cancelado", erro: "Não deu para cancelar o convite" });
    setCancelando(null);
    reler();
  };

  return (
    <>
      {isAdmin && !pessoas.some((p) => p.papel === "owner") && (
        <BarraDeMensagem tom="atencao" className="mb-4">
          Esta empresa está sem proprietário, e só ele muda papéis e remove administradores. Peça ao suporte para definir quem é.
        </BarraDeMensagem>
      )}
      <div className="vx-table">
        <Table>
          {/* No celular cada pessoa vira um bloco de duas linhas: as quatro colunas não cabem. */}
          <TableHeader className="max-sm:hidden">
            <TableRow>
              <TableHead>Pessoa</TableHead>
              <TableHead className="w-44">Papel</TableHead>
              {isOwner && <TableHead className="w-32">Recebe leads</TableHead>}
              {isAdmin && <TableHead className="w-32"><span className="sr-only">Ações</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pessoas.map((p) => {
              const eu = p.id === euId;
              return (
                <TableRow key={p.id} className={LINHA}>
                  <TableCell className={CELULA}><Identidade nome={p.nome} detalhe={[p.cargo, p.email].filter(Boolean).join(", ")} eu={eu} /></TableCell>
                  <TableCell className={cn(CELULA, "max-sm:row-start-2 max-sm:!pl-11")}>
                    {isOwner && !eu ? (
                      <Select value={p.papel} onValueChange={(v) => void mudar(p, { role: v as Papel })}>
                        <SelectTrigger aria-label={`Papel de ${p.nome}`} className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>{PAPEIS.map((x) => <SelectItem key={x.valor} value={x.valor}>{x.rotulo}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : nomeDoPapel(p.papel)}
                  </TableCell>
                  {/* Desligue para conta que tem login mas não prospecta (financeiro@): senão lead novo cai nela. */}
                  {isOwner && <TableCell className={cn(CELULA, "max-sm:row-start-2")}><span className="flex items-center gap-2"><span className="text-xs text-muted-foreground sm:hidden" aria-hidden="true">Leads</span><Switch checked={p.recebeLeads} onCheckedChange={(v) => void mudar(p, { receives_leads: v })} aria-label={`${p.nome} recebe leads novos`} /></span></TableCell>}
                  {isAdmin && <TableCell className={cn(CELULA, "max-sm:col-start-2 max-sm:row-start-1 max-sm:justify-self-end")}>{podeRemover(p) && <Button variant="ghost" size="sm" aria-label={`Remover ${p.nome}`} onClick={() => setRemovendo(p)}><Trash2 aria-hidden="true" />Remover</Button>}</TableCell>}
                </TableRow>
              );
            })}
            {convites.map((c) => (
              <TableRow key={c.id} className={LINHA}>
                <TableCell className={CELULA}><Identidade nome={c.email} detalhe={c.created_at ? `Convite enviado em ${formatarData(c.created_at)}` : "Convite enviado"} /></TableCell>
                <TableCell className={cn(CELULA, "max-sm:row-start-2 max-sm:!pl-11")}><span className="flex flex-wrap items-center gap-x-3">{nomeDoPapel(c.role)}<SeloComPonto tom="atencao">Aguardando</SeloComPonto></span></TableCell>
                {isOwner && <TableCell className="max-sm:hidden" />}
                {isAdmin && <TableCell className={cn(CELULA, "max-sm:col-start-2 max-sm:row-start-1 max-sm:justify-self-end")}><Button variant="ghost" size="sm" aria-label={`Cancelar o convite de ${c.email}`} onClick={() => setCancelando(c)}><Trash2 aria-hidden="true" />Cancelar</Button></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <RemoverPessoa pessoa={removendo} pessoas={pessoas} euId={euId} onFechar={() => setRemovendo(null)} onRemovida={reler} />
      <ConfirmarExclusao aberto={!!cancelando} titulo="Cancelar o convite?" rotulo="Cancelar convite" onConfirmar={cancelar} onFechar={() => setCancelando(null)}>
        O link enviado para {cancelando?.email} deixa de valer. Você pode convidar de novo.
      </ConfirmarExclusao>
    </>
  );
}
