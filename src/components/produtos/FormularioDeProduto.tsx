import { useId, useState, type FormEvent } from "react";
import { Loader2, Trash2 } from "@/components/icones";
import { Campo, CampoDeValor } from "@/components/padrao";
import { LogoUploadField } from "@/components/crm/LogoUploadField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAtualizarProduto, useCriarProduto } from "@/hooks/queries/useProdutos";
import { useOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { useEnquantoAberto } from "@/hooks/useEnquantoAberto";
import { useFechamento, useRascunho, type Fechamento } from "@/hooks/useRascunho";
import type { Produto } from "@/lib/api/produtos";
import { MOEDAS } from "@/lib/formato";
import { ROTULO_DO_TIPO } from "@/lib/produtos-catalogo";

/** Cadastrar e editar produto. */
export function FormularioDeProduto({ aberto, produto, categorias, aoFechar, aoExcluir }: {
  aberto: boolean;
  /** `null` cria. */
  produto: Produto | null;
  /** Categorias já usadas, sugeridas ao digitar. */
  categorias: string[];
  aoFechar: () => void;
  aoExcluir: (p: Produto) => void;
}) {
  const atual = useEnquantoAberto(aberto, produto);
  const fechamento = useFechamento(aoFechar);
  return (
    <>
    <Sheet open={aberto} onOpenChange={(o) => !o && fechamento.fechar()}>
      <SheetContent
        className="sm:max-w-md"
        onOpenAutoFocus={(e) => { if (atual) { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); } }}
      >
        <Formulario produto={atual} categorias={categorias} aoFechar={aoFechar} aoExcluir={aoExcluir} fechamento={fechamento} />
      </SheetContent>
    </Sheet>
    {fechamento.pergunta}
    </>
  );
}

/** Só existe com a gaveta aberta: abrir de novo é sempre um formulário novo. */
function Formulario({ produto, categorias, aoFechar, aoExcluir, fechamento }:
  Omit<Parameters<typeof FormularioDeProduto>[0], "aberto"> & { fechamento: Fechamento }) {
  const agir = useAcao();
  const sugestoes = useId();
  const { data: organizacao } = useOrganizacao();
  const { mutateAsync: criar } = useCriarProduto();
  const { mutateAsync: atualizar } = useAtualizarProduto();
  const moedaDaEmpresa = organizacao?.settings.currency;

  const [nome, setNome] = useState(produto?.nome ?? "");
  const [descricao, setDescricao] = useState(produto?.descricao ?? "");
  const [foto, setFoto] = useState(produto?.foto_url ?? "");
  const [preco, setPreco] = useState<number | null>(produto ? Number(produto.preco) : null);
  const [moedaEscolhida, setMoeda] = useState<string | null>(produto?.moeda ?? null);
  const [unidade, setUnidade] = useState(produto?.unidade ?? "un");
  const [sku, setSku] = useState(produto?.sku ?? "");
  const [categoria, setCategoria] = useState(produto?.categoria ?? "");
  const [tipo, setTipo] = useState(produto?.tipo_cobranca ?? "");
  const [rotuloClientes, setRotuloClientes] = useState(produto?.rotulo_clientes ?? "");
  const [ativo, setAtivo] = useState(produto?.ativo ?? true);
  const [salvando, setSalvando] = useState(false);
  useRascunho(fechamento, { nome, descricao, foto, preco, moedaEscolhida, unidade, sku, categoria, tipo, rotuloClientes, ativo }, { ocupado: salvando });
  const moeda = moedaEscolhida ?? (typeof moedaDaEmpresa === "string" ? moedaDaEmpresa : "BRL");

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (salvando || !nome.trim()) return;
    const patch = {
      nome: nome.trim(),
      descricao: descricao.trim() || null,
      foto_url: foto || null,
      // Em branco é zero: produto com preço sob consulta.
      preco: preco ?? 0,
      moeda,
      unidade: unidade.trim() || "un",
      // Vazio vira null, e não "": o índice único é parcial, e com texto vazio o segundo
      // produto sem código seria recusado.
      sku: sku.trim() || null,
      ativo,
      // Só vão quando há o que gravar: num banco sem as colunas (migração 20261021140000
      // pendente), mandá-las vazias faria todo salvamento falhar.
      ...(categoria.trim() || produto?.categoria ? { categoria: categoria.trim() || null } : {}),
      ...(tipo || produto?.tipo_cobranca ? { tipo_cobranca: tipo || null } : {}),
      ...(rotuloClientes.trim() || produto?.rotulo_clientes ? { rotulo_clientes: rotuloClientes.trim() || null } : {}),
    };
    setSalvando(true);
    const ok = await agir(
      () => (produto ? atualizar({ id: produto.id, patch }) : criar(patch)),
      { ok: produto ? "Produto atualizado" : "Produto cadastrado", erro: "Não foi possível salvar o produto" },
    );
    setSalvando(false);
    if (ok) aoFechar();
  };

  return (
    <form onSubmit={salvar} className="flex min-h-full flex-1 flex-col gap-4">
      <SheetHeader>
        <SheetTitle>{produto ? "Editar produto" : "Novo produto"}</SheetTitle>
        <SheetDescription>{produto ? "Orçamentos já criados mantêm o preço que foi ofertado." : "Ele entra no catálogo dos orçamentos."}</SheetDescription>
      </SheetHeader>

      <div className="space-y-4">
        <LogoUploadField value={foto} onChange={setFoto} bucket="produtos" rotulo="foto" />
        <Campo rotulo="Nome"><Input autoFocus={!produto} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Aparelho de ondas de choque" /></Campo>
        <Campo rotulo="Descrição"><Textarea rows={3} value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="O que está incluído" /></Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Preço"><CampoDeValor moeda={moeda} valor={preco} onChange={setPreco} /></Campo>
          <Campo rotulo="Moeda">
            {(p) => (
              <Select value={moeda} onValueChange={setMoeda}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>{MOEDAS.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </Campo>
          <Campo rotulo="Unidade"><Input value={unidade} onChange={(e) => setUnidade(e.target.value)} placeholder="un, mês, hora" /></Campo>
          <Campo rotulo="Código"><Input value={sku} onChange={(e) => setSku(e.target.value)} /></Campo>
          <Campo rotulo="Categoria"><Input value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ex.: Equipamentos" list={sugestoes} /></Campo>
          <Campo rotulo="Cobrança">
            {(p) => (
              <Select value={tipo || "auto"} onValueChange={(v) => setTipo(v === "auto" ? "" : v)}>
                <SelectTrigger {...p}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Pela unidade</SelectItem>
                  {Object.entries(ROTULO_DO_TIPO).map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </Campo>
        </div>
        <datalist id={sugestoes}>{categorias.map((c) => <option key={c} value={c} />)}</datalist>
        {/* Raro: só aparece para quem já o usa. */}
        {produto?.rotulo_clientes && (
          <Campo rotulo="Como chamar quem compra"><Input value={rotuloClientes} onChange={(e) => setRotuloClientes(e.target.value)} placeholder="clientes" /></Campo>
        )}
        <label className="flex cursor-pointer items-center justify-between gap-4 text-sm">
          Disponível para orçamentos
          <Switch checked={ativo} onCheckedChange={setAtivo} />
        </label>
      </div>

      <SheetFooter className="mt-auto">
        {produto && (
          <Button type="button" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto" disabled={salvando} onClick={() => aoExcluir(produto)}>
            <Trash2 aria-hidden="true" />Excluir
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => fechamento.fechar()} disabled={salvando}>Cancelar</Button>
        <Button type="submit" disabled={!nome.trim() || salvando}>
          {salvando && <Loader2 aria-hidden="true" className="animate-spin" />}{produto ? "Salvar" : "Cadastrar"}
        </Button>
      </SheetFooter>
    </form>
  );
}
