import { useEffect, useRef, useState, type FormEvent } from "react";
import { Image, Loader2, Upload } from "@/components/icones";
import { LogoDaEmpresa } from "@/components/layout/Marca";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useSalvarOrganizacao } from "@/hooks/queries/useOrganizacao";
import { useAcao } from "@/hooks/useAcao";
import { useMarca } from "@/hooks/useMarca";
import { supabase } from "@/integrations/supabase/client";
import { prepararLogo, SEM_MARCA } from "@/lib/marca-da-empresa";
import { cn } from "@/lib/utils";

const MB = 5;

/** Logo e cor da empresa. A cor escolhida já veste o CRM enquanto se escolhe; só fica se salvar. */
export function MarcaDaEmpresa({ soLeitura }: { soLeitura: boolean }) {
  const agir = useAcao();
  const { user } = useAuth();
  const { setCorDaEmpresa } = useTheme();
  const { nome, marca: salva } = useMarca();
  const salvar = useSalvarOrganizacao();
  const [marca, setMarca] = useState(salva);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => setMarca(salva), [salva]);
  useEffect(() => { setCorDaEmpresa(marca.cor || null); return () => setCorDaEmpresa(salva.cor || null); }, [marca.cor, salva.cor, setCorDaEmpresa]);

  const mudou = marca.logo !== salva.logo || marca.cor !== salva.cor;
  const enviar = async (arquivo: File) => {
    setEnviando(true);
    await agir(async () => {
      if (arquivo.size > MB * 1024 * 1024) throw { message: `O máximo é ${MB} MB.` };
      const { imagem, marca: lida } = await prepararLogo(arquivo);
      const caminho = `${user!.id}/marca-${crypto.randomUUID()}.png`;
      const { error } = await supabase.storage.from("email-logos").upload(caminho, imagem, { contentType: "image/png" });
      if (error) throw error;
      setMarca({ ...lida, logo: supabase.storage.from("email-logos").getPublicUrl(caminho).data.publicUrl });
    }, { erro: "Não foi possível usar esta logo" });
    setEnviando(false);
  };
  const gravar = (e: FormEvent) => {
    e.preventDefault();
    void agir(() => salvar.mutateAsync({ settings: { marca } }), { ok: "O CRM está com a cara da sua empresa", erro: "Não foi possível salvar" });
  };
  const cores = [...new Set([...marca.cores, ...(marca.cor ? [marca.cor] : [])])];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Marca</CardTitle>
        <CardDescription>A logo e a cor vestem o CRM de toda a equipe e os orçamentos</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={gravar}>
          <fieldset disabled={soLeitura} className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              {marca.logo ? <LogoDaEmpresa marca={marca} nome={`Logo da ${nome}`} className="h-20 w-44 border border-border p-3 shadow-none" />
                : <span aria-hidden="true" className="flex h-20 w-44 items-center justify-center rounded-md border border-dashed border-border bg-secondary"><Image className="h-6 w-6 text-muted-foreground" /></span>}
              <div className="space-y-1.5">
                <input ref={campo} type="file" aria-label="Escolher a logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={(e) => { const a = e.target.files?.[0]; if (a) void enviar(a); e.target.value = ""; }} />
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={enviando || !user} onClick={() => campo.current?.click()}>
                    {enviando ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Upload aria-hidden="true" />}{enviando ? "Enviando…" : marca.logo ? "Trocar logo" : "Enviar logo"}
                  </Button>
                  {(marca.logo || marca.cor) && <Button type="button" variant="ghost" size="sm" onClick={() => setMarca(SEM_MARCA)}>Tirar a marca</Button>}
                </div>
                <p className="text-xs text-muted-foreground">PNG com fundo transparente ou SVG fica melhor. Até {MB} MB.</p>
              </div>
            </div>

            <div className="space-y-2">
              <p id="cor-da-marca" className="text-sm font-semibold">Cor</p>
              <div role="group" aria-labelledby="cor-da-marca" className="flex flex-wrap items-center gap-2">
                {cores.map((c) => (
                  <button key={c} type="button" aria-label={`Usar a cor ${c}`} aria-pressed={marca.cor === c} onClick={() => setMarca({ ...marca, cor: c })}
                    className={cn("h-9 w-9 rounded-full border border-border outline-none ring-offset-2 ring-offset-card focus-visible:ring-2 focus-visible:ring-ring", marca.cor === c && "ring-2 ring-primary")} style={{ backgroundColor: c }} />
                ))}
                <label className="flex h-control cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring hover:bg-secondary">
                  <input type="color" aria-label="Escolher outra cor" value={marca.cor || "#0f6cbd"} onChange={(e) => setMarca({ ...marca, cor: e.target.value })} className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0" />
                  Outra cor
                </label>
              </div>
              <p className="text-xs text-muted-foreground">O tom é ajustado sozinho para o texto continuar legível no claro e no escuro.</p>
            </div>

            {!soLeitura && <div className="flex justify-end gap-2">
              {mudou && <Button type="button" variant="ghost" onClick={() => setMarca(salva)}>Cancelar</Button>}
              <Button type="submit" disabled={!mudou || enviando || salvar.isPending}>Salvar</Button>
            </div>}
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
