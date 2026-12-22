import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Folder, Loader2, Plus } from "@/components/icones";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAcao } from "@/hooks/useAcao";
import { useOrg } from "@/hooks/useOrg";
import { supabase } from "@/integrations/supabase/client";
import { erroDaFuncao, mensagemErro } from "@/lib/erro-supabase";

type PastaDoGmail = { id: string; nome: string };

/** Pasta no Gmail é uma etiqueta: mover aplica a etiqueta e tira a mensagem da caixa de entrada. */
async function pedirPastas<T>(corpo: Record<string, string>): Promise<T> {
  const res = await supabase.functions.invoke("gmail-labels", { body: corpo });
  const dados = res.data as { ok?: boolean; error?: string } | null;
  if (res.error || !dados?.ok) throw new Error(dados?.error ?? (await erroDaFuncao(res)) ?? "O Gmail não respondeu.");
  return dados as T;
}

export function MoverParaPasta({ gatilho, onMover }: { gatilho: ReactNode; onMover: (pasta: PastaDoGmail) => Promise<boolean> }) {
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const agir = useAcao();
  const [aberto, setAberto] = useState(false);
  const [nova, setNova] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const chave = ["gmail-pastas", orgId];
  // Só quando o menu abre: a lista raramente muda e custa uma ida ao Google.
  const pastas = useQuery({
    queryKey: chave, enabled: aberto, staleTime: 5 * 60_000, retry: false,
    queryFn: async () => (await pedirPastas<{ pastas?: PastaDoGmail[] }>({ acao: "listar" })).pastas ?? [],
  });

  const mover = async (p: PastaDoGmail) => { setAberto(false); await onMover(p); };
  const criarEMover = async () => {
    const nome = nova.trim();
    if (!nome || ocupado) return;
    setOcupado(true);
    let criada: PastaDoGmail | null = null;
    const ok = await agir(async () => { criada = (await pedirPastas<{ pasta: PastaDoGmail }>({ acao: "criar", nome })).pasta; }, { erro: "A pasta não foi criada" });
    setOcupado(false);
    if (!ok || !criada) return;
    setNova("");
    void qc.invalidateQueries({ queryKey: chave });
    await mover(criada);
  };

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>{gatilho}</PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-0">
        <p className="px-3 pb-1 pt-3 text-sm font-semibold">Mover para pasta do Gmail</p>
        <div className="max-h-56 overflow-y-auto px-1 pb-1">
          {pastas.isLoading ? (
            <p role="status" className="px-2 py-2 text-xs text-muted-foreground">Buscando suas pastas…</p>
          ) : pastas.isError ? (
            <p role="alert" className="px-2 py-2 text-xs text-destructive">{mensagemErro(pastas.error)}</p>
          ) : pastas.data?.length ? pastas.data.map((p) => (
            <button key={p.id} type="button" onClick={() => void mover(p)}
              className="flex min-h-8 w-full items-center gap-2 rounded px-2 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-md:min-h-11">
              <Folder aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="truncate">{p.nome}</span>
            </button>
          )) : <p className="px-2 py-2 text-xs text-muted-foreground">Você ainda não tem pastas no Gmail. Crie a primeira abaixo.</p>}
        </div>
        <form className="flex items-center gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void criarEMover(); }}>
          <Input value={nova} onChange={(e) => setNova(e.target.value)} placeholder="Nova pasta" aria-label="Nome da nova pasta" />
          <Button type="submit" variant="outline" className="shrink-0" disabled={!nova.trim() || ocupado}>
            {ocupado ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Plus aria-hidden="true" />}Criar
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
