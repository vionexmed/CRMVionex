import { useState, type FormEvent } from "react";
import { Loader2, Megaphone } from "@/components/icones";
import { LinhaParaCopiar } from "@/components/integrations/BlocoDeCodigo";
import { Campo } from "@/components/padrao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMedicaoDaPlataforma, useSalvarMedicao } from "@/hooks/queries/usePlataforma";
import { useAcao } from "@/hooks/useAcao";
import { lerCadastroDoGoogle, lerPixel, lerTagDoGoogle, type NumerosDosAnuncios } from "@/lib/api/plataforma";
import { linkDoAnuncio } from "@/lib/origem";

/** Os números do Pixel e do Google, e o link que vai no anúncio. Valem nas páginas de antes do login. */
export function MedicaoDosAnuncios() {
  const [aberto, setAberto] = useState(false);
  const { data } = useMedicaoDaPlataforma(aberto);
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild><Button variant="outline"><Megaphone aria-hidden="true" />Anúncios</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Anúncios</DialogTitle>
          <DialogDescription>Conte os cadastros que vêm da Meta e do Google.</DialogDescription>
        </DialogHeader>
        {data ? <Formulario numeros={data} aoSalvar={() => setAberto(false)} /> : <div role="status" aria-label="Carregando" className="flex h-64 items-center justify-center"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-muted-foreground" /></div>}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ numeros, aoSalvar }: { numeros: NumerosDosAnuncios; aoSalvar: () => void }) {
  const [form, setForm] = useState(numeros);
  const { mutateAsync: salvar, isPending } = useSalvarMedicao();
  const agir = useAcao();
  const site = window.location.origin;
  const lidos = { meta: lerPixel(form.meta), google: lerTagDoGoogle(form.google), cadastro: lerCadastroDoGoogle(form.cadastro) };
  const erro = (c: keyof NumerosDosAnuncios, exemplo: string) => (form[c].trim() && !lidos[c] ? `Não parece certo. Exemplo: ${exemplo}` : null);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (await agir(() => salvar({ meta: lidos.meta, google: lidos.google, cadastro: lidos.cadastro }), { ok: "Anúncios salvos", erro: "Não deu para salvar" })) aoSalvar();
  };
  const campo = (c: keyof NumerosDosAnuncios, exemplo: string) => (
    <Input autoComplete="off" spellCheck={false} placeholder={exemplo} value={form[c]} onChange={(e) => setForm({ ...form, [c]: e.target.value })} />
  );
  return (
    <form onSubmit={(e) => void enviar(e)} className="space-y-4">
      <Campo rotulo="Pixel da Meta" ajuda="É o número que aparece no Gerenciador de Eventos da Meta." erro={erro("meta", "123456789012345")}>{campo("meta", "123456789012345")}</Campo>
      <Campo rotulo="Tag do Google" ajuda="Começa com AW-, GT- ou G-." erro={erro("google", "AW-1234567890")}>{campo("google", "AW-1234567890")}</Campo>
      <Campo rotulo="Conversão de cadastro do Google Ads" ajuda="No código que o Google Ads mostra para a conversão, é o que vem depois de send_to." erro={erro("cadastro", "AW-1234567890/AbCdEf")}>{campo("cadastro", "AW-1234567890/AbCdEf")}</Campo>
      <section className="space-y-3 border-t border-border pt-4">
        <h3 className="vx-titulo-secao">Links para usar nos anúncios</h3>
        <div className="space-y-1"><p className="text-sm font-medium">Meta Ads</p><LinhaParaCopiar texto={linkDoAnuncio(site, "meta")} oQue="Link do Meta Ads" /></div>
        <div className="space-y-1"><p className="text-sm font-medium">Google Ads</p><LinhaParaCopiar texto={linkDoAnuncio(site, "google")} oQue="Link do Google Ads" /></div>
        <p className="text-xs text-muted-foreground">Com eles, cada empresa nova aparece aqui com a campanha de onde veio.</p>
      </section>
      <DialogFooter>
        <Button type="submit" disabled={isPending || !!erro("meta", "") || !!erro("google", "") || !!erro("cadastro", "")}>{isPending && <Loader2 aria-hidden="true" className="animate-spin" />}Salvar</Button>
      </DialogFooter>
    </form>
  );
}
