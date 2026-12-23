import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, MoreHorizontal } from "@/components/icones";
import { BlocoDeCodigo, LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { ErrorState } from "@/components/layout/EstadoDaLista";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { BarraDeMensagem, ConfirmarExclusao } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAcao } from "@/hooks/useAcao";
import { supabase } from "@/integrations/supabase/client";
import { gravar } from "@/lib/erro-supabase";
import { formatarData, formatarNumero, formatarTempoRelativo, pluralizar } from "@/lib/formato";
import { enderecoPublico } from "@/lib/endereco-publico";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** `formulario` só cadastra lead e pode ficar no código do site; `sistema` lê e grava, e não pode. */
type EscopoDaChave = "formulario" | "sistema";
const ESCOPOS: { valor: EscopoDaChave; rotulo: string }[] = [
  { valor: "formulario", rotulo: "Formulário do site" },
  { valor: "sistema", rotulo: "Outro sistema" },
];

type Chave = {
  id: string; name: string; key_prefix: string; created_at: string | null;
  last_used_at: string | null; is_active: boolean | null; request_count: number | null; escopo: EscopoDaChave;
};

export const chavesKey = (orgId: string | null) => ["api-keys", orgId] as const;

export function useChavesDeApi(orgId: string | null) {
  return useQuery({
    queryKey: chavesKey(orgId),
    enabled: !!orgId,
    // `key_hash` fica de fora de propósito: a tela não precisa dele, então ele não vem ao navegador.
    queryFn: async () => (await supabase.from("api_keys")
      .select("id, name, key_prefix, created_at, last_used_at, is_active, request_count, escopo")
      .eq("org_id", orgId!).order("created_at", { ascending: false }).throwOnError()).data as Chave[],
  });
}

const API = enderecoPublico("public-api");

/** Chaves de acesso à API. A chave inteira só existe na tela, uma vez: o banco guarda o resumo dela. */
export function ApiKeysTab({ orgId, userId }: { orgId: string | null; userId?: string }) {
  const agir = useAcao();
  const cache = useQueryClient();
  const { data: chaves = [], isPending, isError, refetch } = useChavesDeApi(orgId);
  const [nome, setNome] = useState("");
  const [escopo, setEscopo] = useState<EscopoDaChave>("formulario");
  const [nova, setNova] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [excluindo, setExcluindo] = useState<Chave | null>(null);
  const reler = () => cache.invalidateQueries({ queryKey: chavesKey(orgId) });

  const gerar = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !nome.trim() || ocupado) return;
    setOcupado(true);
    const chave = `vx_${crypto.randomUUID().replace(/-/g, "")}`;
    const ok = await agir(async () => {
      const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave)));
      await gravar(supabase.from("api_keys").insert({
        org_id: orgId, name: nome.trim(), key_prefix: chave.slice(0, 8), created_by: userId, escopo,
        key_hash: Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""),
      }));
    }, { erro: "Não foi possível gerar a chave" });
    setOcupado(false);
    if (!ok) return;
    setNova(chave);
    setNome("");
    void reler();
  };

  const mudar = async (c: Chave, ativa: boolean) => {
    await agir(() => gravar(supabase.from("api_keys").update({ is_active: ativa }).eq("id", c.id)), ativa
      ? { ok: "Chave reativada", erro: "Não foi possível reativar a chave" }
      : { ok: "Chave desativada", detalhe: "Você pode reativá-la quando quiser.", erro: "Não foi possível desativar a chave" });
    void reler();
  };

  const excluir = async () => {
    if (!excluindo) return;
    await agir(() => gravar(supabase.from("api_keys").delete().eq("id", excluindo.id)), { ok: "Chave excluída", erro: "Não foi possível excluir a chave" });
    setExcluindo(null);
    void reler();
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Chaves de acesso</CardTitle>
          <CardDescription>Uma por uso, para desligar um sem parar os outros. A do formulário só cadastra leads; a de outro sistema lê, altera e exclui, e nunca deve ir para o código de um site.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={gerar} className="flex flex-wrap gap-2">
            <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome, por exemplo: site" aria-label="Nome da chave" className="min-w-40 flex-1" />
            <Select value={escopo} onValueChange={(v) => setEscopo(v as EscopoDaChave)}>
              <SelectTrigger aria-label="Para que é a chave" className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>{ESCOPOS.map((e) => <SelectItem key={e.valor} value={e.valor}>{e.rotulo}</SelectItem>)}</SelectContent>
            </Select>
            <Button type="submit" variant="outline" disabled={!nome.trim() || ocupado}><KeyRound aria-hidden="true" />Gerar chave</Button>
          </form>

          {nova && (
            <div className="space-y-2">
              <BarraDeMensagem tom="atencao" acao={<Button variant="ghost" size="sm" onClick={() => setNova(null)}>Já copiei</Button>}>
                Copie agora. Por segurança, esta chave não aparece de novo.
              </BarraDeMensagem>
              <LinhaParaCopiar texto={nova} oQue="Chave nova" />
            </div>
          )}

          {isError ? <ErrorState titulo="Não foi possível carregar as chaves" onTentarNovamente={() => void refetch()} />
            : isPending ? <Skeleton className="h-control w-full" />
            : chaves.length === 0 ? <p className="py-2 text-sm text-muted-foreground">Nenhuma chave gerada ainda.</p>
            : (
              <ul className="divide-y divide-border">
                {chaves.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{c.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {ESCOPOS.find((e) => e.valor === c.escopo)?.rotulo} · <span className="font-mono">{c.key_prefix}…</span> · criada em {formatarData(c.created_at)}
                        {c.last_used_at ? ` · usada ${formatarTempoRelativo(c.last_used_at)}` : " · nunca usada"}
                        {c.request_count ? ` · ${formatarNumero(c.request_count)} ${pluralizar(c.request_count, "chamada")}` : ""}
                      </p>
                    </div>
                    <SeloComPonto tom={c.is_active ? "sucesso" : "neutro"}>{c.is_active ? "Ativa" : "Desativada"}</SeloComPonto>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Ações da chave ${c.name}`}><MoreHorizontal aria-hidden="true" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => void mudar(c, !c.is_active)}>{c.is_active ? "Desativar" : "Reativar"}</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onSelect={() => setExcluindo(c)}>Excluir</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                ))}
              </ul>
            )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Como chamar a API</CardTitle>
          <CardDescription>Zapier, Make ou o seu próprio sistema leem e gravam por este endereço, com a chave no cabeçalho.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <LinhaParaCopiar texto={API} oQue="Endereço da API" />
          <BlocoDeCodigo oQue="Exemplo de chamada" codigo={`curl -X POST "${API}/contacts" \\
  -H "Authorization: Bearer vx_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{ "first_name": "João", "email": "joao@empresa.com" }'`} />
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
            {[
              ["Registros", "contacts, companies, deals, activities"],
              ["Ler", "GET /contacts ou GET /contacts/:id, até 200 por vez com limit e offset"],
              ["Criar", "POST /contacts"],
              ["Alterar", "PUT /contacts/:id"],
              ["Excluir", "DELETE /contacts/:id"],
            ].map(([nome, valor]) => (
              <div key={nome} className="contents">
                <dt className="font-semibold">{nome}</dt>
                <dd className="font-mono text-xs leading-5 text-muted-foreground max-sm:mb-2">{valor}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <ConfirmarExclusao aberto={!!excluindo} titulo={`Excluir a chave “${excluindo?.name ?? ""}”?`} onConfirmar={excluir} onFechar={() => setExcluindo(null)}>
        O sistema que ainda usa esta chave perde o acesso na hora. Não dá para desfazer; se quiser só pausar, desative.
      </ConfirmarExclusao>
    </>
  );
}
