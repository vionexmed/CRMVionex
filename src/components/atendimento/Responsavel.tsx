import { ChevronDown, UserPlus } from "@/components/icones";
import { Iniciais } from "@/components/layout/ListaV1";
import { avisar } from "@/components/padrao/avisar";
import { MenuDeOpcoes } from "@/components/padrao/MenuDeOpcoes";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useDefinirResponsavel } from "@/hooks/queries/useAtendimento";
import { useMembers } from "@/hooks/queries/useMembers";
import { toast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";
import { cn } from "@/lib/utils";

const NINGUEM = "ninguem";

/**
 * Quem da equipe cuida desta conversa.
 *
 * O número é um só para a empresa, então é isto que evita duas pessoas respondendo o mesmo
 * cliente. É o responsável do CONTATO: o mesmo da ficha, dos negócios e das metas, e não um
 * segundo dono só do atendimento. Quem responde primeiro a uma pessoa sem responsável
 * assume sozinho, no envio.
 */
export function Responsavel({ contactId, ownerId, compacto, className }: {
  contactId: string; ownerId: string | null;
  /** No celular mostra só as iniciais: o cabeçalho divide a linha com o nome do contato. */
  compacto?: boolean; className?: string;
}) {
  const { user } = useAuth();
  const { data: membros = [], isLoading } = useMembers();
  const definir = useDefinirResponsavel();
  const nomeDe = (id: string | null) => {
    const m = membros.find((x) => x.id === id);
    return m?.name || m?.email || "";
  };
  if (isLoading) return null;

  const mudar = (novo: string | null) => {
    if (novo === ownerId) return;
    definir.mutate({ contactId, ownerId: novo }, {
      onSuccess: () => {
        // Quem assume vai escrever em seguida, e o aviso cobriria o campo de resposta. O
        // próprio botão já mostra "Você".
        if (novo === user?.id) return;
        avisar({
          titulo: novo === null ? "Conversa sem responsável" : `Agora com ${nomeDe(novo)}`,
          acao: { rotulo: "Desfazer", aoClicar: () => definir.mutate({ contactId, ownerId }) },
        });
      },
      onError: (e) => toast({ title: "Responsável não alterado", description: mensagemErro(e), variant: "destructive" }),
    });
  };

  if (!ownerId) {
    return (
      <Button variant="outline" size="sm" className={className} disabled={!user || definir.isPending} onClick={() => mudar(user!.id)}>
        <UserPlus aria-hidden="true" className={cn(compacto && "max-md:hidden")} />Assumir
      </Button>
    );
  }

  const nome = nomeDe(ownerId) || "Fora da equipe";
  // Quem está olhando vem primeiro: passar para si é o que mais se faz.
  const equipe = [...membros].sort((a, b) => Number(b.id === user?.id) - Number(a.id === user?.id) || nomeDe(a.id).localeCompare(nomeDe(b.id)));
  return (
    <MenuDeOpcoes
      rotuloDaLista="Responsável" alinhamento="end" valor={ownerId}
      onChange={(v) => mudar(v === NINGUEM ? null : v)}
      opcoes={[
        ...equipe.map((m) => ({ valor: m.id, rotulo: nomeDe(m.id), detalhe: m.id === user?.id ? "Você" : undefined, icone: <Iniciais nome={nomeDe(m.id)} tamanho="sm" /> })),
        { valor: NINGUEM, rotulo: "Sem responsável", separada: true },
      ]}
      gatilho={
        <button type="button" aria-haspopup="listbox" aria-label={`Responsável: ${nome}. Trocar`} title={`Responsável: ${nome}`}
          className={cn(
            "inline-flex h-9 min-w-0 items-center gap-2 rounded-md px-2 text-sm text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:h-11",
            compacto && "max-md:w-11 max-md:justify-center max-md:px-0",
            className,
          )}>
          <Iniciais nome={nome} tamanho="sm" destaque={ownerId === user?.id} />
          <span className={cn("max-w-32 truncate", compacto && "max-md:hidden")}>{ownerId === user?.id ? "Você" : nome}</span>
          <ChevronDown aria-hidden="true" className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground", compacto && "max-md:hidden")} />
        </button>
      }
    />
  );
}
