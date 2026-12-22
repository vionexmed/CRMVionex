import { useState } from "react";
import { Loader2 } from "@/components/icones";
import { EscolherArquivo } from "@/components/padrao";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { SeloComPonto } from "@/components/layout/ListaV1";
import { useToast } from "@/hooks/use-toast";
import { mensagemErro } from "@/lib/erro-supabase";
import { detectarSeparador, lerTexto, parseCSV } from "@/lib/csv";
import { formatarMoeda, formatarNumero, pluralizar } from "@/lib/formato";
import { produtosApi, type Produto } from "@/lib/api/produtos";
import { useOrg } from "@/hooks/useOrg";
import { useQueryClient } from "@tanstack/react-query";
import {
  CAMPOS_DE_PRODUTO, mapearColunasDeProduto, planejarProdutos, type LinhaPlanejada,
} from "@/lib/importar-produtos";

const ROTULO: Record<LinhaPlanejada["situacao"], string> = {
  novo: "Novo", existe: "Já existe", repetido: "Repetido", invalido: "Inválido",
};
const TOM = { novo: "sucesso", existe: "neutro", repetido: "neutro", invalido: "perigo" } as const;

/**
 * Importar produtos de uma planilha, no padrão do importador de contatos:
 * escolher o arquivo, ver a PRÉVIA do que vai acontecer com cada linha, e só
 * então gravar. Quem já está no catálogo (mesmo nome ou código) não é
 * duplicado nem tem o preço sobrescrito.
 */
export function ImportarProdutosModal({
  aberto, aoFechar, existentes,
}: {
  aberto: boolean;
  aoFechar: () => void;
  existentes: Pick<Produto, "nome" | "sku">[];
}) {
  const { toast } = useToast();
  const { orgId } = useOrg();
  const qc = useQueryClient();
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [arquivo, setArquivo] = useState("");
  const [plano, setPlano] = useState<LinhaPlanejada[] | null>(null);
  const [colunas, setColunas] = useState<string[]>([]);

  const fechar = () => { setPlano(null); setArquivo(""); setColunas([]); aoFechar(); };

  const aplicar = (linhas: string[][], nome: string) => {
    const naoVazias = linhas.filter((r) => r.some((c) => String(c ?? "").trim()));
    if (naoVazias.length < 2) {
      toast({ title: "Arquivo vazio", description: "Precisa de um cabeçalho e ao menos uma linha.", variant: "destructive" });
      return;
    }
    const mapa = mapearColunasDeProduto(naoVazias[0]);
    if (!mapa.includes("nome")) {
      toast({
        title: "Não achei a coluna de nome",
        description: "Use um cabeçalho como Nome ou Produto. Colunas aceitas: nome, descrição, preço, categoria.",
        variant: "destructive",
      });
      return;
    }
    setColunas(mapa.filter((c): c is NonNullable<typeof c> => !!c).map((c) => CAMPOS_DE_PRODUTO.find((x) => x.chave === c)!.rotulo));
    setArquivo(nome);
    setPlano(planejarProdutos(naoVazias.slice(1), mapa, existentes));
  };

  const lerArquivo = async (file: File) => {
    setLendo(true);
    try {
      if (/\.xlsx$/i.test(file.name)) {
        // Import dinâmico: a biblioteca de planilha só baixa para quem importa.
        const { readSheet } = await import("read-excel-file/browser");
        const linhas = await readSheet(file);
        aplicar(linhas.map((r) => r.map((c) => (c === null || c === undefined ? "" : c instanceof Date ? c.toISOString() : String(c)))), file.name);
      } else {
        const texto = await lerTexto(file);
        aplicar(parseCSV(texto, detectarSeparador(texto)), file.name);
      }
    } catch (err) {
      toast({ title: "Não consegui ler o arquivo", description: mensagemErro(err), variant: "destructive" });
    } finally {
      setLendo(false);
    }
  };

  const novos = plano?.filter((l) => l.situacao === "novo") ?? [];
  const contar = (s: LinhaPlanejada["situacao"]) => plano?.filter((l) => l.situacao === s).length ?? 0;

  const importar = async () => {
    if (!orgId || novos.length === 0) return;
    setGravando(true);
    try {
      await produtosApi.criarVarios(orgId, novos.map((l) => l.produto!));
      await qc.invalidateQueries({ queryKey: ["produtos", orgId] });
      toast({ title: `${novos.length} ${pluralizar(novos.length, "produto importado", "produtos importados")}` });
      fechar();
    } catch (err) {
      toast({ title: "Não foi possível importar", description: mensagemErro(err), variant: "destructive" });
    } finally {
      setGravando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar produtos</DialogTitle>
          <DialogDescription>
            {plano
              ? `Colunas lidas de ${arquivo}: ${colunas.join(", ").toLowerCase()}.`
              : "A primeira linha precisa ter o nome das colunas. Só a do nome do produto é obrigatória."}
          </DialogDescription>
        </DialogHeader>

        {!plano ? (
          <EscolherArquivo aceita=".xlsx,.csv" dica="Planilha do Excel (.xlsx) ou .csv, com nome, descrição, preço e categoria" lendo={lendo} onArquivo={(f) => void lerArquivo(f)} />
        ) : (
          <>
            <p className="text-sm">
              {[
                [novos.length, pluralizar(novos.length, "novo")],
                [contar("existe"), `já ${pluralizar(contar("existe"), "existe", "existem")}`],
                [contar("repetido"), pluralizar(contar("repetido"), "repetido")],
                [contar("invalido"), pluralizar(contar("invalido"), "inválido")],
              ].filter(([n], i) => i === 0 || Number(n) > 0).map(([n, t]) => `${n} ${t}`).join(" · ")}
            </p>
            <div className="vx-table">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto</TableHead>
                    <TableHead className="hidden sm:table-cell">Categoria</TableHead>
                    <TableHead className="text-right">Preço</TableHead>
                    <TableHead>Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plano.slice(0, 100).map((l) => (
                    <TableRow key={l.linha}>
                      <TableCell className="font-semibold">{l.nomeBruto || <span className="font-normal text-muted-foreground">Linha {l.linha}</span>}</TableCell>
                      <TableCell className="hidden sm:table-cell">{l.produto?.categoria ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{l.produto ? formatarMoeda(l.produto.preco) : "—"}</TableCell>
                      <TableCell>
                        <SeloComPonto tom={TOM[l.situacao]}>{ROTULO[l.situacao]}</SeloComPonto>
                        {l.motivo && l.situacao === "invalido" && <p className="text-xs text-muted-foreground">{l.motivo}</p>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {plano.length > 100 && <p className="text-xs text-muted-foreground">As 100 primeiras de {formatarNumero(plano.length)} linhas.</p>}
          </>
        )}

        <DialogFooter>
          {plano
            ? <Button variant="outline" onClick={() => setPlano(null)} disabled={gravando}>Trocar arquivo</Button>
            : <Button variant="outline" onClick={fechar}>Cancelar</Button>}
          {plano && (
            <Button onClick={importar} disabled={gravando || novos.length === 0}>
              {gravando && <Loader2 aria-hidden="true" className="animate-spin" />}
              {novos.length === 0 ? "Nada a importar" : `Importar ${formatarNumero(novos.length)} ${pluralizar(novos.length, "produto")}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
