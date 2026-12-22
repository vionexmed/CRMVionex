import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "@/components/icones";
import { EmptyState, ErrorState, LoadingState } from "@/components/layout/EstadoDaLista";
import { Iniciais, SeloComPonto, type Tom } from "@/components/layout/ListaV1";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMembers } from "@/hooks/queries/useMembers";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { formatarDataHora, normalizarBusca } from "@/lib/formato";

const LIMITE = 200;

/** Exclusão é perigo; exportação é dado saindo da empresa. O resto é rotina e não tem cor. */
const ACOES: Record<string, { feito: string; opcao: string; tom?: Tom }> = {
  create: { feito: "Criou", opcao: "Criação" },
  update: { feito: "Alterou", opcao: "Alteração" },
  delete: { feito: "Excluiu", opcao: "Exclusão", tom: "perigo" },
  export: { feito: "Exportou", opcao: "Exportação", tom: "atencao" },
  import: { feito: "Importou", opcao: "Importação" },
  invite: { feito: "Convidou", opcao: "Convite" },
  login: { feito: "Entrou", opcao: "Entrada" },
  logout: { feito: "Saiu", opcao: "Saída" },
};

/** O registro é gravado ora no singular, ora com o nome da tabela; o filtro aceita os dois. */
const REGISTROS: { nome: string; plural: string; formas: string[] }[] = [
  { nome: "Contato", plural: "Contatos", formas: ["contact", "contacts"] },
  { nome: "Negócio", plural: "Negócios", formas: ["deal", "deals"] },
  { nome: "Empresa", plural: "Empresas", formas: ["company", "companies"] },
  { nome: "Atividade", plural: "Atividades", formas: ["activity", "activities"] },
  { nome: "Usuário", plural: "Usuários", formas: ["user", "users", "profiles"] },
];
const nomeDoRegistro = (tipo: string) => REGISTROS.find((r) => r.formas.includes(tipo))?.nome ?? tipo;

export function AuditoriaTab() {
  const { orgId } = useOrg();
  const [acao, setAcao] = useState("all");
  const [registro, setRegistro] = useState("all");
  const [busca, setBusca] = useState("");

  const { data = [], isPending, isError, refetch } = useQuery({
    queryKey: ["auditoria", orgId, acao, registro],
    enabled: !!orgId,
    refetchOnMount: "always",
    queryFn: async () => {
      let consulta = supabase.from("audit_logs").select("id, created_at, action, entity_type, entity_id, user_id, ip_address")
        .eq("org_id", orgId!).order("created_at", { ascending: false }).limit(LIMITE);
      if (acao !== "all") consulta = consulta.eq("action", acao);
      if (registro !== "all") consulta = consulta.in("entity_type", REGISTROS.find((r) => r.nome === registro)!.formas);
      return (await consulta.throwOnError()).data ?? [];
    },
  });

  // Autor resolvido aqui: audit_logs.user_id aponta para auth.users, que o PostgREST não atravessa.
  const { data: membros = [] } = useMembers();
  const nomeDe = (id: string | null) => { const m = membros.find((x) => x.id === id); return m ? m.name || m.email || "Sem nome" : null; };

  const termo = normalizarBusca(busca);
  // Busca pelo que está ESCRITO na tela, e não pelo código gravado no banco.
  const linhas = !termo ? data : data.filter((l) =>
    normalizarBusca([nomeDoRegistro(l.entity_type), ACOES[l.action]?.feito ?? l.action, nomeDe(l.user_id)].filter(Boolean).join(" ")).includes(termo));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Input type="search" placeholder="Buscar por pessoa, ação ou registro" aria-label="Buscar no registro" value={busca} onChange={(e) => setBusca(e.target.value)} className="w-full sm:w-72" />
        <Select value={acao} onValueChange={setAcao}>
          <SelectTrigger aria-label="Ação" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as ações</SelectItem>
            {Object.entries(ACOES).map(([v, a]) => <SelectItem key={v} value={v}>{a.opcao}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={registro} onValueChange={setRegistro}>
          <SelectTrigger aria-label="Registro" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os registros</SelectItem>
            {REGISTROS.map((r) => <SelectItem key={r.nome} value={r.nome}>{r.plural}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {isPending ? <LoadingState linhas={6} />
        : isError ? <ErrorState titulo="Não foi possível carregar o registro" onTentarNovamente={() => void refetch()} />
        : linhas.length === 0 ? <EmptyState icone={ScrollText} titulo="Nada por aqui" descricao={data.length ? "Nenhum registro com essa busca." : "Criações, alterações e exclusões aparecem aqui."} />
        : (
          <>
            <div className="vx-table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pessoa</TableHead>
                    <TableHead>Ação</TableHead>
                    <TableHead>Registro</TableHead>
                    <TableHead className="hidden md:table-cell">IP</TableHead>
                    <TableHead className="text-right">Quando</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhas.map((l) => {
                    const pessoa = nomeDe(l.user_id);
                    const a = ACOES[l.action];
                    return (
                      <TableRow key={l.id}>
                        <TableCell>
                          {pessoa ? <span className="flex min-w-0 items-center gap-2"><Iniciais nome={pessoa} tamanho="sm" /><span className="truncate">{pessoa}</span></span>
                            : <span className="text-muted-foreground">Sistema</span>}
                        </TableCell>
                        <TableCell>{a?.tom ? <SeloComPonto tom={a.tom}>{a.feito}</SeloComPonto> : a?.feito ?? l.action}</TableCell>
                        <TableCell title={l.entity_id ?? undefined}>{nomeDoRegistro(l.entity_type)}</TableCell>
                        <TableCell className="hidden text-muted-foreground md:table-cell">{l.ip_address ? String(l.ip_address) : "—"}</TableCell>
                        <TableCell className="whitespace-nowrap text-right text-muted-foreground">{formatarDataHora(l.created_at)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {data.length === LIMITE && <p className="text-xs text-muted-foreground">Os {LIMITE} registros mais recentes. Filtre por ação ou registro para ver outros.</p>}
          </>
        )}
    </div>
  );
}
