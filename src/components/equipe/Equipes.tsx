import { useState, type FormEvent } from "react";
import { Check, Plus, Trash2, UsersRound } from "@/components/icones";
import { EmptyState } from "@/components/layout/EstadoDaLista";
import { Iniciais } from "@/components/layout/ListaV1";
import { BotaoDeIcone, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { Pessoa } from "@/hooks/queries/useEquipe";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import { pluralizar } from "@/lib/formato";

type Equipe = { id: string; name: string };

/** Agrupamentos de pessoas. Não mudam o que cada uma pode ver nem fazer. */
export function Equipes({ orgId, equipes, vinculos, pessoas, isAdmin, reler }: {
  orgId: string;
  equipes: Equipe[];
  vinculos: { team_id: string; user_id: string }[];
  pessoas: Pessoa[];
  isAdmin: boolean;
  reler: () => void;
}) {
  const agir = useAcao();
  const [nome, setNome] = useState("");
  const [excluindo, setExcluindo] = useState<Equipe | null>(null);

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) return;
    if (await agir(() => gravar(supabase.from("teams").insert({ org_id: orgId, name: nome.trim() })), { ok: "Equipe criada", erro: "Não foi possível criar a equipe" })) setNome("");
    reler();
  };

  const alternar = async (equipe: string, pessoa: string, dentro: boolean) => {
    await agir(() => dentro
      ? gravar(supabase.from("team_members").delete().eq("team_id", equipe).eq("user_id", pessoa))
      : gravar(supabase.from("team_members").insert({ team_id: equipe, user_id: pessoa })), { erro: "Não foi possível mudar a equipe" });
    reler();
  };

  const excluir = async () => {
    if (!excluindo) return;
    await agir(() => gravar(supabase.from("teams").delete().eq("id", excluindo.id)), { ok: "Equipe excluída", erro: "Não foi possível excluir a equipe" });
    setExcluindo(null);
    reler();
  };

  return (
    <>
      {isAdmin && (
        <form onSubmit={criar} className="flex gap-2">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da nova equipe" aria-label="Nome da nova equipe" className="min-w-0 flex-1 sm:max-w-sm" />
          <Button type="submit" variant="outline" disabled={!nome.trim()}><Plus aria-hidden="true" />Criar</Button>
        </form>
      )}

      {equipes.length === 0 ? <EmptyState icone={UsersRound} titulo="Nenhuma equipe criada" descricao="Junte pessoas por região, produto ou função." /> : equipes.map((t) => {
        const dentro = new Set(vinculos.filter((v) => v.team_id === t.id).map((v) => v.user_id));
        const membros = pessoas.filter((p) => dentro.has(p.id));
        return (
          <Card key={t.id}>
            <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
              <div className="min-w-0"><CardTitle className="truncate">{t.name}</CardTitle><CardDescription>{membros.length} {pluralizar(membros.length, "pessoa")}</CardDescription></div>
              {isAdmin && (
                <div className="flex shrink-0 gap-1">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="outline" size="sm">Escolher pessoas</Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
                      {pessoas.map((p) => (
                        <DropdownMenuItem key={p.id} role="menuitemcheckbox" aria-checked={dentro.has(p.id)} onSelect={(e) => { e.preventDefault(); void alternar(t.id, p.id, dentro.has(p.id)); }}>
                          <Check aria-hidden="true" className={dentro.has(p.id) ? "" : "invisible"} />{p.nome}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <BotaoDeIcone aria-label={`Excluir a equipe ${t.name}`} icone={<Trash2 aria-hidden="true" />} onClick={() => setExcluindo(t)} />
                </div>
              )}
            </CardHeader>
            {membros.length > 0 && (
              <CardContent>
                <ul className="flex flex-wrap gap-x-5 gap-y-3">
                  {membros.map((p) => <li key={p.id} className="flex items-center gap-2 text-sm"><Iniciais nome={p.nome} tamanho="sm" />{p.nome}</li>)}
                </ul>
              </CardContent>
            )}
          </Card>
        );
      })}

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir a equipe “${excluindo?.name ?? ""}”?`} onConfirmar={excluir} onFechar={() => setExcluindo(null)}>
        Só o agrupamento some. Ninguém perde acesso nem registros.
      </ConfirmarExclusao>
    </>
  );
}
