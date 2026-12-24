import { useState, type FormEvent } from "react";
import { Key, Loader2, UserX } from "@/components/icones";
import { Campo } from "@/components/padrao";
import { avisar } from "@/components/padrao/avisar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAcessos, useMudarAcesso } from "@/hooks/queries/usePlataforma";
import { useAcao } from "@/hooks/useAcao";
import { useToast } from "@/hooks/use-toast";
import type { AcessoDaPlataforma } from "@/lib/api/plataforma";
import { mensagemErro } from "@/lib/erro-supabase";

const PARECE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Quem pode abrir a Plataforma. Só o dono entra aqui, e é por aqui que ele dá e tira o acesso de outras pessoas. */
export function AcessosDaPlataforma() {
  const [aberto, setAberto] = useState(false);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild><Button variant="outline"><Key aria-hidden="true" />Acessos</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Quem abre o Painel</DialogTitle>
          <DialogDescription>Só quem está nesta lista entra aqui. O resto do CRM não muda.</DialogDescription>
        </DialogHeader>
        {aberto && <Conteudo />}
      </DialogContent>
    </Dialog>
  );
}

function Conteudo() {
  const { data: acessos, isPending } = useAcessos(true);
  const dar = useMudarAcesso("dar");
  const tirar = useMudarAcesso("tirar");
  const agir = useAcao();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const valido = PARECE_EMAIL.test(email.trim());

  const adicionar = async (e: FormEvent) => {
    e.preventDefault();
    if (!valido || dar.isPending) return;
    try {
      const r = (await dar.mutateAsync(email.trim())) as { estado?: string };
      avisar(r.estado === "agora" ? { titulo: "Acesso liberado" }
        : r.estado === "ja_tinha" ? { titulo: "Essa pessoa já tinha acesso" }
        : { titulo: "Convite guardado", detalhe: "Vale assim que a pessoa criar a conta e confirmar o e-mail." });
      setEmail("");
    } catch (err) {
      toast({ title: "Não deu para dar o acesso", description: mensagemErro(err), variant: "destructive" });
    }
  };

  const remover = (a: AcessoDaPlataforma) =>
    void agir(() => tirar.mutateAsync(a.email), {
      ok: "Acesso removido", detalhe: a.email,
      desfazer: () => dar.mutateAsync(a.email),
      erro: "Não deu para remover",
    });

  return (
    <div className="space-y-5">
      <form onSubmit={(e) => void adicionar(e)} className="flex items-end gap-2">
        <Campo rotulo="Dar acesso a um e-mail" className="flex-1">
          <Input type="email" autoComplete="off" spellCheck={false} placeholder="nome@empresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Campo>
        <Button type="submit" disabled={!valido || dar.isPending}>{dar.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}Dar acesso</Button>
      </form>

      {isPending ? <div role="status" aria-label="Carregando" className="flex h-24 items-center justify-center"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {(acessos ?? []).map((a) => (
              <li key={a.email} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{a.nome || a.email}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.nome ? a.email : "Ainda sem conta"}</p>
                </div>
                {a.sou_eu ? <span className="shrink-0 rounded-md bg-primary-fill px-2 py-0.5 text-xs font-medium text-primary-foreground">Você</span>
                  : !a.tem_conta ? <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">Convidado</span>
                  : null}
                {!a.sou_eu && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remover ${a.email}`} onClick={() => remover(a)} disabled={tirar.isPending}>
                    <UserX aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
